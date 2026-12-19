import { formatTimestamp } from "@/lib/format";
import { leadSourceLabel, leadStatusAccent, leadStatusLabels, proposalStateDetail, proposalStateLabels, proposalStateTones, type LeadStatus, type ProposalState, type RequestFacts } from "./pipeline";
import { proposalTypeLabels, isProposalType } from "@/lib/proposals/types";
import type { Accent } from "@/lib/ui/accents";
import { formatAuPhone } from "@/lib/validation/common";

// What the board, the list and the client page show for each lead. Plain values only, so it can be handed to
// browser components.

export type LeadCard = {
  id: string;
  clientName: string;
  contact: string;
  email: string | null;
  phone: string | null;
  siteAddress: string | null;
  status: LeadStatus;
  statusLabel: string;
  statusAccent: Accent;
  source: string;
  typeLabel: string | null;
  rooms: number;
  budgetCents: number | null;
  feeCents: number | null;
  proposal: { id: string; version: number; state: ProposalState; label: string; tone: "neutral" | "brand" | "good" | "warn" | Accent; detail: string } | null;
  projectId: string | null;
  updated: string;
  updatedAt: string;
};

type Input = {
  lead: {
    id: string;
    clientName: string;
    contactName: string | null;
    email: string | null;
    phone: string | null;
    siteAddress: string | null;
    source: string;
    proposalType: string | null;
    rooms: string[];
    budgetCents: number | null;
    projectId: string | null;
    updatedAt: Date;
  };
  status: LeadStatus;
  agreement: { id: string; version: number; type: string; content: { fee: { exGstCents: number } } } | null;
  request: RequestFacts | null;
  proposal: ProposalState | null;
};

export function toLeadCard({ lead, status, agreement, request, proposal }: Input): LeadCard {
  const type = agreement?.type ?? lead.proposalType;
  return {
    id: lead.id,
    clientName: lead.clientName,
    contact: [lead.contactName && lead.contactName !== lead.clientName ? lead.contactName : null, lead.email, formatAuPhone(lead.phone)].filter(Boolean).join(", "),
    email: lead.email,
    phone: lead.phone,
    siteAddress: lead.siteAddress,
    status,
    statusLabel: leadStatusLabels[status],
    statusAccent: leadStatusAccent[status],
    source: leadSourceLabel(lead.source),
    typeLabel: isProposalType(type) ? proposalTypeLabels[type] : null,
    rooms: lead.rooms.length,
    budgetCents: lead.budgetCents,
    feeCents: agreement?.content.fee.exGstCents ?? null,
    proposal:
      agreement && proposal
        ? { id: agreement.id, version: agreement.version, state: proposal, label: proposalStateLabels[proposal], tone: proposalStateTones[proposal], detail: proposalStateDetail(proposal, request) }
        : null,
    projectId: lead.projectId,
    updated: formatTimestamp(lead.updatedAt),
    updatedAt: lead.updatedAt.toISOString(),
  };
}
