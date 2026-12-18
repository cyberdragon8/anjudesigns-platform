import "server-only";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { agreements, signatureRequests, signatures, studioProposalSettings } from "@/lib/db/schema";
import type { RequestFacts } from "@/lib/leads/pipeline";
import { proposalSettingsFrom } from "./settings";
import type { ProposalSettings } from "./types";

// Every query takes the studio id and filters on it.

export type Agreement = typeof agreements.$inferSelect;
export type AgreementRequest = typeof signatureRequests.$inferSelect;

export async function getProposalSettings(studioId: string): Promise<ProposalSettings> {
  const [row] = await db.select().from(studioProposalSettings).where(eq(studioProposalSettings.studioId, studioId)).limit(1);
  return proposalSettingsFrom(row);
}

export async function getAgreement(studioId: string, id: string): Promise<Agreement | null> {
  const [row] = await db.select().from(agreements).where(and(eq(agreements.studioId, studioId), eq(agreements.id, id))).limit(1);
  return row ?? null;
}

export async function listAgreements(studioId: string, where: { leadIds?: string[]; projectIds?: string[] }): Promise<Agreement[]> {
  const leadIds = where.leadIds ?? [];
  const projectIds = where.projectIds ?? [];
  if (!leadIds.length && !projectIds.length) return [];
  return db
    .select()
    .from(agreements)
    .where(and(eq(agreements.studioId, studioId), or(leadIds.length ? inArray(agreements.leadId, leadIds) : undefined, projectIds.length ? inArray(agreements.projectId, projectIds) : undefined)))
    .orderBy(desc(agreements.version), desc(agreements.createdAt))
    .limit(2000);
}

// The signing requests for some agreements, newest first, each with its signature where there is one.
export async function requestsForAgreements(studioId: string, agreementIds: string[]) {
  if (!agreementIds.length) return [];
  return db
    .select({ request: signatureRequests, signature: signatures })
    .from(signatureRequests)
    .leftJoin(signatures, eq(signatures.requestId, signatureRequests.id))
    .where(and(eq(signatureRequests.studioId, studioId), eq(signatureRequests.kind, "agreement"), inArray(signatureRequests.targetId, agreementIds)))
    .orderBy(desc(signatureRequests.sentAt))
    .limit(2000);
}

// The newest request for each agreement, as the facts the board and lead page describe.
export function latestRequestByAgreement(rows: { request: AgreementRequest }[]): Map<string, AgreementRequest> {
  const map = new Map<string, AgreementRequest>();
  for (const { request } of rows) if (!map.has(request.targetId)) map.set(request.targetId, request);
  return map;
}

export const requestFacts = (r: AgreementRequest | null | undefined): RequestFacts | null =>
  r ? { status: r.status, expiresAt: r.expiresAt, sentAt: r.sentAt, respondedAt: r.respondedAt, firstViewedAt: r.firstViewedAt, lastViewedAt: r.lastViewedAt } : null;
