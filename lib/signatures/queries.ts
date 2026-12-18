import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { clients, projectMembers, projects, signatureRequests, signatures, studios, users } from "@/lib/db/schema";
import { hashToken, looksLikeToken } from "@/lib/presentations/tokens";
import { locksDocument, requestState, type SignatureKind, type SignableKind } from "./document";

// Every query takes the studio id and filters on it, apart from the lookup by link, which finds the studio
// from the link itself.

export type SignatureRequest = typeof signatureRequests.$inferSelect;
export type Signature = typeof signatures.$inferSelect;

// Who is looking at a signing page. Only a client on the project, or the person the link was sent to, can sign.
// The studio can look but not sign.
export type SigningViewer = { kind: "studio"; name: string } | { kind: "client"; userId: string; name: string; email: string } | { kind: "link"; name: string; email: string };

export type SigningAccess = { request: SignatureRequest; signature: Signature | null; viewer: SigningViewer; studioName: string; projectName: string };

async function withDetails(request: SignatureRequest, viewer: SigningViewer): Promise<SigningAccess> {
  const [[signature], [studio], [project]] = await Promise.all([
    db.select().from(signatures).where(and(eq(signatures.studioId, request.studioId), eq(signatures.requestId, request.id))).limit(1),
    db.select({ name: studios.name }).from(studios).where(eq(studios.id, request.studioId)).limit(1),
    request.projectId ? db.select({ name: projects.name }).from(projects).where(and(eq(projects.studioId, request.studioId), eq(projects.id, request.projectId))).limit(1) : [],
  ]);
  return { request, signature: signature ?? null, viewer, studioName: studio?.name ?? "Your designer", projectName: project?.name ?? "" };
}

// For the signed-in signing page: a client on the request's project, or someone from the studio.
export async function accessBySession(requestId: string): Promise<SigningAccess | null> {
  if (!/^[0-9a-f-]{36}$/.test(requestId)) return null;
  const ctx = await getContext();
  if (!ctx) return null;
  const [request] = await db.select().from(signatureRequests).where(and(eq(signatureRequests.studioId, ctx.studio.id), eq(signatureRequests.id, requestId))).limit(1);
  if (!request) return null;
  if (ctx.role !== "client" && can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage")) return withDetails(request, { kind: "studio", name: ctx.user.name });
  if (ctx.role !== "client" || !request.projectId) return null;
  const [member] = await db
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .where(and(eq(projectMembers.studioId, ctx.studio.id), eq(projectMembers.projectId, request.projectId), eq(projectMembers.userId, ctx.user.id)))
    .limit(1);
  if (!member) return null;
  return withDetails(request, { kind: "client", userId: ctx.user.id, name: ctx.user.name, email: ctx.user.email });
}

// For the emailed link. A cancelled request has no link any more, so it is simply not found.
export async function accessByToken(token: string): Promise<SigningAccess | null> {
  if (!looksLikeToken(token)) return null;
  const [request] = await db.select().from(signatureRequests).where(eq(signatureRequests.tokenHash, hashToken(token))).limit(1);
  if (!request) return null;
  return withDetails(request, { kind: "link", name: request.recipientName, email: request.recipientEmail });
}

// Every request for one proposal or presentation, newest first, with its signature where there is one.
export async function requestsFor(studioId: string, kind: SignatureKind, targetId: string) {
export async function requestsFor(studioId: string, kind: SignableKind, targetId: string) {
  const rows = await db
    .select({ request: signatureRequests, signature: signatures })
    .from(signatureRequests)
    .leftJoin(signatures, eq(signatures.requestId, signatureRequests.id))
    .where(and(eq(signatureRequests.studioId, studioId), eq(signatureRequests.kind, kind), eq(signatureRequests.targetId, targetId)))
    .orderBy(desc(signatureRequests.sentAt))
    .limit(30);
  return rows;
}

// The most recent signed request for a document, used for the certificate page of the PDF.
export async function latestSigned(studioId: string, kind: SignatureKind, targetId: string) {
export async function latestSigned(studioId: string, kind: SignableKind, targetId: string) {
  const [row] = await db
    .select({ request: signatureRequests, signature: signatures })
    .from(signatureRequests)
    .innerJoin(signatures, eq(signatures.requestId, signatureRequests.id))
    .where(and(eq(signatureRequests.studioId, studioId), eq(signatureRequests.kind, kind), eq(signatureRequests.targetId, targetId), eq(signatureRequests.status, "signed")))
    .orderBy(desc(signatures.signedAt))
    .limit(1);
  return row ?? null;
}

// What a signed-in client has been asked to sign across their projects.
export async function requestsForClient(studioId: string, projectIds: string[]) {
  if (!projectIds.length) return [];
  return db
    .select({ id: signatureRequests.id, title: signatureRequests.title, status: signatureRequests.status, expiresAt: signatureRequests.expiresAt, sentAt: signatureRequests.sentAt, respondedAt: signatureRequests.respondedAt, projectName: projects.name })
    .from(signatureRequests)
    .innerJoin(projects, eq(signatureRequests.projectId, projects.id))
    .where(and(eq(signatureRequests.studioId, studioId), inArray(signatureRequests.projectId, projectIds), inArray(signatureRequests.status, ["sent", "signed"])))
    .orderBy(desc(signatureRequests.sentAt))
    .limit(50);
}

// Who a document can be sent to: clients invited to the project, and the project's client if they have an email.
export async function signerChoices(studioId: string, projectId: string): Promise<{ email: string; name: string }[]> {
  const [members, [project]] = await Promise.all([
    db
      .select({ name: users.name, email: users.email })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .where(and(eq(projectMembers.studioId, studioId), eq(projectMembers.projectId, projectId))),
    db
      .select({ name: clients.name, email: clients.email })
      .from(projects)
      .leftJoin(clients, eq(projects.clientId, clients.id))
      .where(and(eq(projects.studioId, studioId), eq(projects.id, projectId)))
      .limit(1),
  ]);
  const all = [...members, ...(project?.email && project.name ? [{ name: project.name, email: project.email }] : [])];
  const seen = new Set<string>();
  return all.flatMap((p) => {
    const email = p.email.trim().toLowerCase();
    if (!email || seen.has(email)) return [];
    seen.add(email);
    return [{ email, name: p.name }];
  });
}

// True while a document is out for signature or has been signed. Such a proposal cannot be edited.
export async function signatureLocked(studioId: string, kind: SignatureKind, targetId: string): Promise<boolean> {
export async function signatureLocked(studioId: string, kind: SignableKind, targetId: string): Promise<boolean> {
  const rows = await db
    .select({ status: signatureRequests.status, expiresAt: signatureRequests.expiresAt })
    .from(signatureRequests)
    .where(and(eq(signatureRequests.studioId, studioId), eq(signatureRequests.kind, kind), eq(signatureRequests.targetId, targetId), inArray(signatureRequests.status, ["sent", "signed"])));
  return locksDocument(rows.map((r) => requestState(r)));
}

// Notes that the person a request was sent to has opened it. Only a request still waiting is touched, and the
// first time is kept.
export async function recordRequestView(requestId: string) {
  const [row] = await db
    .update(signatureRequests)
    .set({ firstViewedAt: sql`coalesce(${signatureRequests.firstViewedAt}, now())`, lastViewedAt: sql`now()` })
    .where(and(eq(signatureRequests.id, requestId), eq(signatureRequests.status, "sent")))
    .returning({ studioId: signatureRequests.studioId, kind: signatureRequests.kind, targetId: signatureRequests.targetId, firstViewedAt: signatureRequests.firstViewedAt });
  return row ?? null;
}
