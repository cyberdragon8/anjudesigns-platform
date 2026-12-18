import { formatTimestamp } from "@/lib/format";
import type { Accent } from "@/lib/ui/accents";

// The pure parts of leads: the pipeline's stages, how a lead moves between them, how a proposal's progress
// is described, and the board's totals. Nothing here touches the database, so all of it is unit tested.

export const leadStatuses = ["new", "proposal_drafted", "proposal_sent", "signed", "lost"] as const;
export type LeadStatus = (typeof leadStatuses)[number];
export const isLeadStatus = (value: unknown): value is LeadStatus => typeof value === "string" && (leadStatuses as readonly string[]).includes(value);

export const leadStatusLabels: Record<LeadStatus, string> = { new: "New", proposal_drafted: "Proposal Drafted", proposal_sent: "Proposal Sent", signed: "Signed", lost: "Lost" };
export const leadStatusAccent: Record<LeadStatus, Accent> = { new: "slate", proposal_drafted: "ochre", proposal_sent: "plum", signed: "sage", lost: "clay" };

export const leadSources = [
  { value: "referral", label: "Referral" },
  { value: "website", label: "Website" },
  { value: "instagram", label: "Instagram" },
  { value: "repeat_client", label: "Repeat Client" },
  { value: "other", label: "Other" },
] as const;
export type LeadSource = (typeof leadSources)[number]["value"];
export const leadSourceLabel = (value: string | null | undefined) => leadSources.find((s) => s.value === value)?.label ?? "Other";

export type LeadEvent = "proposal_started" | "proposal_sent" | "proposal_cancelled" | "proposal_declined" | "proposal_signed" | "marked_signed" | "marked_lost" | "reopened";

// Where a lead goes when something happens. A signed lead stays signed: it has become a client.
export function statusAfter(status: LeadStatus, event: LeadEvent, opts: { hasProposals?: boolean } = {}): LeadStatus {
  if (status === "signed") return "signed";
  switch (event) {
    case "proposal_started":
      return status === "new" || status === "lost" ? "proposal_drafted" : status;
    case "proposal_sent":
      return "proposal_sent";
    case "proposal_cancelled":
    case "proposal_declined":
      return status === "proposal_sent" ? "proposal_drafted" : status;
    case "proposal_signed":
    case "marked_signed":
      return "signed";
    case "marked_lost":
      return "lost";
    case "reopened":
      return status === "lost" ? (opts.hasProposals ? "proposal_drafted" : "new") : status;
  }
}

// What a designer can do by hand from the lead page.
export const canMarkLost = (status: LeadStatus) => status !== "signed" && status !== "lost";
export const canReopen = (status: LeadStatus) => status === "lost";
export const canMarkSigned = (status: LeadStatus) => status !== "signed";

// ----- A proposal's progress, as the board and lead page show it -----

export type ProposalState = "draft" | "sent" | "viewed" | "signed" | "declined" | "expired" | "cancelled";

export type RequestFacts = { status: string; expiresAt: Date; sentAt: Date; respondedAt: Date | null; firstViewedAt: Date | null; lastViewedAt: Date | null };

export function proposalState(agreementStatus: string, request: RequestFacts | null, now = new Date()): ProposalState {
  if (agreementStatus === "signed" || request?.status === "signed") return "signed";
  if (agreementStatus === "declined" || request?.status === "declined") return "declined";
  // A cancelled request puts the proposal back to a draft that can be edited and sent again.
  if (!request || request.status !== "sent") return "draft";
  if (request.expiresAt.getTime() <= now.getTime()) return "expired";
  return request.firstViewedAt ? "viewed" : "sent";
}

export const proposalStateLabels: Record<ProposalState, string> = { draft: "Draft", sent: "Sent", viewed: "Viewed", signed: "Signed", declined: "Declined", expired: "Expired", cancelled: "Cancelled" };
export const proposalStateTones: Record<ProposalState, "neutral" | "brand" | "good" | "warn" | Accent> = { draft: "neutral", sent: "brand", viewed: "plum", signed: "good", declined: "warn", expired: "warn", cancelled: "neutral" };

// One line about where a proposal is up to, such as "Sent 18 Dec 2026, open until 1 Jan 2027".
export function proposalStateDetail(state: ProposalState, request: RequestFacts | null): string {
  if (!request) return state === "draft" ? "Not sent yet" : "";
  const viewed = request.firstViewedAt
    ? request.lastViewedAt && request.lastViewedAt.getTime() - request.firstViewedAt.getTime() > 60_000
      ? `First opened ${formatTimestamp(request.firstViewedAt)}, last opened ${formatTimestamp(request.lastViewedAt)}`
      : `Opened ${formatTimestamp(request.firstViewedAt)}`
    : "";
  switch (state) {
    case "sent":
      return `Sent ${formatTimestamp(request.sentAt)}, open until ${formatTimestamp(request.expiresAt)}`;
    case "viewed":
      return `${viewed}, open until ${formatTimestamp(request.expiresAt)}`;
    case "expired":
      return `Link expired ${formatTimestamp(request.expiresAt)}${viewed ? `. ${viewed}` : ", never opened"}`;
    case "signed":
      return request.respondedAt ? `Signed ${formatTimestamp(request.respondedAt)}` : "Signed";
    case "declined":
      return request.respondedAt ? `Declined ${formatTimestamp(request.respondedAt)}` : "Declined";
    case "cancelled":
      return "Request cancelled";
    default:
      return "Not sent yet";
  }
}

// ----- Totals for the board -----

export type PipelineRow = { status: LeadStatus; budgetCents: number | null; feeCents: number | null };
export type PipelineTotals = {
  open: number;
  // Design fees proposed to open leads, before GST.
  openFeeCents: number;
  // Client budgets of open leads.
  openBudgetCents: number;
  byStatus: Record<LeadStatus, { count: number; feeCents: number; budgetCents: number }>;
};

export const isOpen = (status: LeadStatus) => status !== "signed" && status !== "lost";

export function pipelineTotals(rows: PipelineRow[]): PipelineTotals {
  const byStatus = Object.fromEntries(leadStatuses.map((s) => [s, { count: 0, feeCents: 0, budgetCents: 0 }])) as PipelineTotals["byStatus"];
  let open = 0;
  let openFeeCents = 0;
  let openBudgetCents = 0;
  for (const row of rows) {
    const bucket = byStatus[row.status];
    bucket.count++;
    bucket.feeCents += row.feeCents ?? 0;
    bucket.budgetCents += row.budgetCents ?? 0;
    if (isOpen(row.status)) {
      open++;
      openFeeCents += row.feeCents ?? 0;
      openBudgetCents += row.budgetCents ?? 0;
    }
  }
  return { open, openFeeCents, openBudgetCents, byStatus };
}
