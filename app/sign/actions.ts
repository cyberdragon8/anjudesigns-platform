"use server";

import { and, eq, gt } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { signatureRequests, signatures } from "@/lib/db/schema";
import { appOrigin } from "@/lib/presentations/notify";
import { advanceStage } from "@/lib/projects/stage";
import { allowRequest } from "@/lib/security/rate-limit";
import { buildDocument } from "@/lib/signatures/build";
import { AGREEMENT_TEXT, documentHash, firstIp, requestState, type SignableKind } from "@/lib/signatures/document";
import { notifyStudioOfResponse } from "@/lib/signatures/notify";
import { accessBySession, accessByToken, type SigningAccess } from "@/lib/signatures/queries";
import { declineSchema, signSchema } from "@/lib/validation/signatures";
import { variationApproved, variationDeclined } from "@/lib/variations/workflow";

const fail = (formError: string) => ({ ok: false as const, formError });
const unavailable = fail("This document is no longer available to sign. Ask your designer to send it again.");
const refSchema = z.union([z.object({ token: z.string().max(100) }), z.object({ requestId: z.uuid() })]);

async function evidence() {
  const h = await headers();
  return { ipAddress: firstIp(h.get("x-forwarded-for"), h.get("x-real-ip")), userAgent: (h.get("user-agent") ?? "unknown").slice(0, 500) };
}

// Finds the request from the emailed link or the signed-in client. Someone from the studio can look but never sign.
async function resolve(ref: unknown): Promise<SigningAccess | null> {
  const parsed = refSchema.safeParse(ref);
  if (!parsed.success) return null;
  if ("token" in parsed.data) {
    // Links are long random values. This stops anyone trying many of them from one address.
    const { ipAddress } = await evidence();
    if (!(await allowRequest(`sign:${ipAddress}`, 30, 10 * 60))) return null;
    return accessByToken(parsed.data.token);
  }
  return accessBySession(parsed.data.requestId);
}

export async function signDocument(ref: unknown, input: unknown) {
  const parsed = signSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const access = await resolve(ref);
  if (!access || access.viewer.kind === "studio") return unavailable;
  const { request, viewer } = access;
  const state = requestState(request);
  if (state === "signed") return fail("This document has already been signed.");
  if (state !== "sent") return unavailable;

  // What is signed must still be exactly what was sent. If the studio has changed it, it has to be sent again.
  const built = await buildDocument(request.studioId, request.projectId, request.kind as SignableKind, request.targetId);
  if (!built || documentHash(built.document) !== request.documentHash) return fail("This document has changed since it was sent to you. Ask your designer to send the latest version.");

  // Only one signature can claim the request: the update succeeds only while it is still waiting and in date.
  const now = new Date();
  const claimed = await db
    .update(signatureRequests)
    .set({ status: "signed", respondedAt: now, updatedAt: now })
    .where(and(eq(signatureRequests.id, request.id), eq(signatureRequests.status, "sent"), gt(signatureRequests.expiresAt, now)))
    .returning({ id: signatureRequests.id });
  if (!claimed.length) return fail("This document has just been signed or is no longer available. Refresh to see.");

  const { ipAddress, userAgent } = await evidence();
  try {
    await db.insert(signatures).values({
      studioId: request.studioId,
      requestId: request.id,
      signerUserId: viewer.kind === "client" ? viewer.userId : null,
      signerName: viewer.name,
      signerEmail: viewer.email,
      typedName: parsed.data.typedName,
      drawnSignature: parsed.data.drawnSignature || null,
      agreedText: AGREEMENT_TEXT,
      ipAddress,
      userAgent,
      signedAt: now,
    });
  } catch (error) {
    // Put the request back so it can be signed again.
    await db.update(signatureRequests).set({ status: "sent", respondedAt: null }).where(eq(signatureRequests.id, request.id));
    console.error("Saving a signature failed", error);
    return fail("Your signature could not be saved. Check your connection and try again.");
  }

  await audit({ studioId: request.studioId, userId: viewer.kind === "client" ? viewer.userId : null, action: "signature.signed", targetType: request.kind, targetId: request.targetId, meta: { requestId: request.id, signer: viewer.name } });
  // A signed proposal starts the design work. Signed final selections mean the project is approved.
  // A signed variation is approved, and the schedule is changed to match it.
  if (request.kind === "proposal") await advanceStage(request.studioId, request.projectId, "concept", { reason: "proposal_signed" });
  else if (request.kind === "variation") await variationApproved(request.studioId, request.targetId, `Signed online by ${viewer.name}.`);
  else await advanceStage(request.studioId, request.projectId, "approved", { reason: "selections_signed" });
  await notifyStudioOfResponse({ request, signerName: viewer.name, outcome: "signed", origin: await appOrigin() });
  return { ok: true as const };
}

export async function declineDocument(ref: unknown, input: unknown) {
  const parsed = declineSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const access = await resolve(ref);
  if (!access || access.viewer.kind === "studio") return unavailable;
  const { request, viewer } = access;
  if (requestState(request) !== "sent") return unavailable;
  const now = new Date();
  const done = await db
    .update(signatureRequests)
    .set({ status: "declined", declineReason: parsed.data.reason || null, respondedAt: now, updatedAt: now })
    .where(and(eq(signatureRequests.id, request.id), eq(signatureRequests.status, "sent")))
    .returning({ id: signatureRequests.id });
  if (!done.length) return unavailable;
  if (request.kind === "variation") await variationDeclined(request.studioId, request.targetId, parsed.data.reason ? `Declined by ${viewer.name}: ${parsed.data.reason}`.slice(0, 400) : `Declined by ${viewer.name}.`);
  await audit({ studioId: request.studioId, userId: viewer.kind === "client" ? viewer.userId : null, action: "signature.declined", targetType: request.kind, targetId: request.targetId, meta: { requestId: request.id, signer: viewer.name } });
  await notifyStudioOfResponse({ request, signerName: viewer.name, outcome: "declined", reason: parsed.data.reason || null, origin: await appOrigin() });
  return { ok: true as const };
}
