import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { presentations } from "@/lib/db/schema";
import { loadSections } from "@/lib/presentations/content";
import { getProposal } from "@/lib/projects/queries";
import { getAgreement } from "@/lib/proposals/queries";
import { renderAgreement } from "@/lib/proposals/render";
import type { SignatureKind, SignedDocument } from "./document";
import { buildVariationDocument } from "@/lib/variations/queries";
import type { SignableKind, SignedDocument } from "./document";

// Builds the document a client signs from what is saved now. Only what a client is already shown goes in:
// the proposal text, the selected items at the client's price, or a variation's lines at the client's price.
// Trade cost and margin never do.

export type BuiltDocument = { title: string; document: SignedDocument };

export async function buildProposalDocument(studioId: string, projectId: string, proposalId: string): Promise<BuiltDocument | null> {
  const proposal = await getProposal(studioId, projectId, proposalId);
  if (!proposal) return null;
  const { title, sections } = proposal.content;
  return { title, document: { kind: "proposal", title, sections: sections.map((s) => ({ heading: s.heading, body: s.body })) } };
}

// The final selections in a presentation: every room of furniture and finishes it shows, with prices.
// Returns null when the presentation does not exist, and an empty rooms list when it shows no items.
export async function buildPresentationDocument(studioId: string, projectId: string, presentationId: string): Promise<BuiltDocument | null> {
  const [presentation] = await db
    .select()
    .from(presentations)
    .where(and(eq(presentations.studioId, studioId), eq(presentations.projectId, projectId), eq(presentations.id, presentationId)))
    .limit(1);
  if (!presentation) return null;
  const sections = await loadSections(studioId, projectId, presentationId);
  const rooms = sections.flatMap((s) =>
    s.kind === "items" && s.items.length
      ? [
          {
            title: s.title,
            items: s.items.map((i) => ({ name: i.name, product: i.product, quantity: i.quantity, priceCents: i.priceCents, totalCents: i.totalCents })),
            totalCents: s.totalCents,
          },
        ]
      : [],
  );
  const title = `${presentation.title}: Final Selections`;
  return {
    title,
    document: { kind: "presentation", title, intro: presentation.intro ?? null, rooms, totalCents: rooms.reduce((sum, r) => sum + r.totalCents, 0) },
  };
}

// An interior design agreement, rendered from what is saved. Everything it says, including the studio's details,
// is held in the agreement itself, so the same agreement always gives the same document.
export async function buildAgreementDocument(studioId: string, agreementId: string): Promise<BuiltDocument | null> {
  const agreement = await getAgreement(studioId, agreementId);
  if (!agreement) return null;
  const document = renderAgreement(agreement.content, agreement.type);
  return { title: `${document.title}: ${document.typeLabel}`, document };
}

export function buildDocument(studioId: string, projectId: string | null, kind: SignatureKind, targetId: string): Promise<BuiltDocument | null> {
  if (kind === "agreement") return buildAgreementDocument(studioId, targetId);
  if (!projectId) return Promise.resolve(null);
export function buildDocument(studioId: string, projectId: string, kind: SignableKind, targetId: string): Promise<BuiltDocument | null> {
  if (kind === "variation") return buildVariationDocument(studioId, projectId, targetId);
  return kind === "proposal" ? buildProposalDocument(studioId, projectId, targetId) : buildPresentationDocument(studioId, projectId, targetId);
}
