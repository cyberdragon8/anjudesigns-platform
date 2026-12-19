"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { presentations, signatureRequests } from "@/lib/db/schema";
import { marginGate } from "@/lib/finance/margin-guard";
import { appOrigin } from "@/lib/presentations/notify";
import { newToken } from "@/lib/presentations/tokens";
import { getProject } from "@/lib/projects/queries";
import { buildDocument } from "@/lib/signatures/build";
import { documentHash, isSignatureKind, projectSignatureKinds, requestState, signingExpiry } from "@/lib/signatures/document";
import { emailSigningRequest } from "@/lib/signatures/notify";
import { signerChoices } from "@/lib/signatures/queries";
import { sendForSignatureSchema } from "@/lib/validation/signatures";
import { markVariationSent, variationRequestCancelled, variationSendProblem } from "@/lib/variations/workflow";

const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();
const kindSchema = z.enum(projectSignatureKinds);

// Sends a proposal, a presentation's final selections, or a variation, to one person on the project to sign. What is sent is
// copied and fingerprinted now, so the client signs exactly this, whatever changes later.
export async function sendForSignature(projectId: string, kind: unknown, targetId: string, input: unknown, marginAck?: unknown) {
  const ctx = await requirePermission("projects.manage");
  const parsedKind = kindSchema.safeParse(kind);
  const parsed = sendForSignatureSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  if (!parsedKind.success || !uuid.safeParse(projectId).success || !uuid.safeParse(targetId).success) return fail("That document no longer exists.");
  const studioId = ctx.studio.id;
  const found = await getProject(studioId, projectId);
  if (!found) return fail("That project no longer exists.");

  const recipient = (await signerChoices(studioId, projectId)).find((p) => p.email === parsed.data.recipient.toLowerCase());
  if (!recipient) return { ok: false as const, fieldErrors: { recipient: ["Choose someone invited to this project"] } };

  if (parsedKind.data === "presentation") {
    const [p] = await db.select({ status: presentations.status }).from(presentations).where(and(eq(presentations.studioId, studioId), eq(presentations.id, targetId))).limit(1);
    if (p?.status !== "published") return fail("Publish the presentation before sending its selections for signature.");
  }
  if (parsedKind.data === "variation") {
    const problem = await variationSendProblem(studioId, projectId, targetId);
    if (problem) return fail(problem);
  }
  const built = await buildDocument(studioId, projectId, parsedKind.data, targetId);
  if (!built) return fail("That document no longer exists.");
  if (built.document.kind === "presentation" && !built.document.rooms.length) return fail("Add a room's furniture and finishes to the presentation first. There is nothing to sign off yet.");
  if (parsedKind.data === "presentation") {
    // Signing off the selections fixes their prices, so the project's margin is checked first.
    const stop = await marginGate(ctx, found.project, "send_for_signature", marginAck);
    if (stop) return stop;
  }

  // One request out at a time for each document, so a client is never asked to sign two versions.
  const open = await db
    .select({ id: signatureRequests.id, status: signatureRequests.status, expiresAt: signatureRequests.expiresAt })
    .from(signatureRequests)
    .where(and(eq(signatureRequests.studioId, studioId), eq(signatureRequests.kind, parsedKind.data), eq(signatureRequests.targetId, targetId), inArray(signatureRequests.status, ["sent", "signed"])));
  const states = open.map((r) => requestState(r));
  if (parsedKind.data === "proposal" && states.includes("signed")) return fail("This proposal is already signed. Write a new version to send changes.");
  if (states.includes("sent")) return fail("This is already waiting for a signature. Resend or cancel that request first.");

  const token = newToken();
  const expiresAt = signingExpiry(Number(parsed.data.days));
  const [request] = await db
    .insert(signatureRequests)
    .values({
      studioId,
      projectId,
      kind: parsedKind.data,
      targetId,
      title: built.title.slice(0, 200),
      documentHash: documentHash(built.document),
      snapshot: built.document,
      recipientName: recipient.name,
      recipientEmail: recipient.email,
      tokenHash: token.hash,
      sentBy: ctx.user.id,
      expiresAt,
    })
    .returning();
  // A variation that is out with the client is locked until they answer or the request is cancelled.
  if (parsedKind.data === "variation") await markVariationSent(studioId, targetId);
  await audit({ studioId, userId: ctx.user.id, action: "signature.sent", targetType: parsedKind.data, targetId, meta: { requestId: request.id } });
  const emailed = await emailSigningRequest({ studioId, requestId: request.id, to: recipient.email, name: recipient.name, studioName: ctx.studio.name, title: request.title, link: `${await appOrigin()}/sign/${token.token}`, expiresAt, project: { studioId, projectId } });
  return { ok: true as const, emailed };
}

async function ownRequest(requestId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(requestId).success) return null;
  const [request] = await db.select().from(signatureRequests).where(and(eq(signatureRequests.studioId, ctx.studio.id), eq(signatureRequests.id, requestId))).limit(1);
  return request ? { ctx, request } : null;
}

// Stops a request. The emailed link stops working straight away.
export async function cancelSignature(requestId: string) {
  const found = await ownRequest(requestId);
  if (!found) return fail("That request no longer exists.");
  const { ctx, request } = found;
  if (request.status !== "sent") return fail("Only a request still waiting for a signature can be cancelled.");
  const done = await db
    .update(signatureRequests)
    .set({ status: "cancelled", tokenHash: null, respondedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(signatureRequests.id, request.id), eq(signatureRequests.status, "sent")))
    .returning({ id: signatureRequests.id });
  if (!done.length) return fail("It was signed or declined a moment ago. Refresh to see.");
  if (request.kind === "variation") await variationRequestCancelled(ctx.studio.id, request.targetId);
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "signature.cancelled", targetType: request.kind, targetId: request.targetId, meta: { requestId: request.id } });
  return { ok: true as const };
}

// Emails the request again with a fresh link and a fresh time limit. The old link stops working.
// The document is checked first: if it has changed, it has to be sent as a new request instead.
export async function resendSignature(requestId: string) {
  const found = await ownRequest(requestId);
  if (!found) return fail("That request no longer exists.");
  const { ctx, request } = found;
  if (request.status !== "sent") return fail("Only a request still waiting for a signature can be resent.");
  const built = isSignatureKind(request.kind) ? await buildDocument(ctx.studio.id, request.projectId, request.kind, request.targetId) : null;
  if (!built || documentHash(built.document) !== request.documentHash) return fail("The document has changed since it was sent. Cancel this request and send it again.");

  const token = newToken();
  const days = Math.max(7, Math.round((request.expiresAt.getTime() - request.sentAt.getTime()) / 86_400_000));
  const expiresAt = signingExpiry(days);
  const done = await db
    .update(signatureRequests)
    .set({ tokenHash: token.hash, expiresAt, updatedAt: new Date() })
    .where(and(eq(signatureRequests.id, request.id), eq(signatureRequests.status, "sent")))
    .returning({ id: signatureRequests.id });
  if (!done.length) return fail("It was signed or declined a moment ago. Refresh to see.");
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "signature.resent", targetType: request.kind, targetId: request.targetId, meta: { requestId: request.id } });
  const emailed = await emailSigningRequest({ studioId: ctx.studio.id, requestId: request.id, to: request.recipientEmail, name: request.recipientName, studioName: ctx.studio.name, title: request.title, link: `${await appOrigin()}/sign/${token.token}`, expiresAt, again: true, project: request.projectId ? { studioId: ctx.studio.id, projectId: request.projectId } : undefined });
  return { ok: true as const, emailed };
}
