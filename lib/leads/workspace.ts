import { formatMoney, moneyInputValue, parseMoney } from "@/lib/pricing/money";
import { suggestFee, type FeeSuggestion } from "@/lib/proposals/fees";
import { contentFromForm, roomsFromText, roomsToText, type AgreementForm } from "@/lib/proposals/form";
import { missingForSending, newAgreementContent, placeholderValues, renderAgreement, unknownPlaceholders } from "@/lib/proposals/render";
import { setupSteps } from "@/lib/proposals/setup";
import { isProposalType, type AgreementContent, type AgreementDocument, type ProposalSettings, type ProposalType } from "@/lib/proposals/types";
import { enquiryBudgetRanges, enquiryTimings } from "@/lib/validation/enquiry";
import { formatAuPhone } from "@/lib/validation/common";
import type { LeadInput } from "@/lib/validation/leads";
import type { LeadDraft } from "./extract";

// The pure parts of the New Lead and Proposal workspace: its steps, the quick choices that write into a lead's
// rooms and notes, the proposal a lead would get before one is written, and how a change to the lead carries into
// a proposal already started. Nothing here touches the database, so all of it is unit tested.

export const workspaceSteps = [
  {
    key: "client",
    label: "Client",
    text: "Who the enquiry is from and how to reach them.",
  },
  {
    key: "project",
    label: "Project",
    text: "The rooms, budget, timing and what they want.",
  },
  {
    key: "proposal",
    label: "Proposal",
    text: "The kind of proposal, the fee and the scope.",
  },
  { key: "send", label: "Send", text: "Check it over, then send it to sign." },
] as const;
export type WorkspaceStep = (typeof workspaceSteps)[number]["key"];
export const isWorkspaceStep = (value: unknown): value is WorkspaceStep => typeof value === "string" && workspaceSteps.some((s) => s.key === value);
export const stepAfter = (step: WorkspaceStep, by: 1 | -1): WorkspaceStep => {
  const i = workspaceSteps.findIndex((s) => s.key === step);
  return workspaceSteps[Math.min(workspaceSteps.length - 1, Math.max(0, i + by))].key;
};

// A saved lead as the form's values.
export function leadInputOf(lead: {
  clientName: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  siteAddress: string | null;
  source: string;
  proposalType: string | null;
  rooms: string[];
  budgetCents: number | null;
  notes: string | null;
}): LeadInput {
  return {
    clientName: lead.clientName,
    contactName: lead.contactName ?? "",
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    siteAddress: lead.siteAddress ?? "",
    source: lead.source,
    proposalType: isProposalType(lead.proposalType) ? lead.proposalType : "",
    rooms: roomsToText(lead.rooms),
    budget: moneyInputValue(lead.budgetCents),
    notes: lead.notes ?? "",
  };
}

export const emptyLead: LeadInput = {
  clientName: "",
  contactName: "",
  email: "",
  phone: "",
  siteAddress: "",
  source: "other",
  proposalType: "",
  rooms: "",
  budget: "",
  notes: "",
};

// The step a field is on, so a save that fails can open the step with the problem.
const projectFields = new Set(["proposalType", "rooms", "budget", "notes"]);
export const stepForLeadField = (field: string): WorkspaceStep => (projectFields.has(field) ? "project" : "client");

// ----- Filling from a pasted enquiry -----

// What a pasted enquiry adds to the details already typed. Only what the enquiry states is filled in, so nothing
// typed is wiped by a blank. The notes from the enquiry go under any notes already there.
export function fillFromEnquiry(current: LeadInput, draft: LeadDraft): { values: LeadInput; filled: (keyof LeadInput)[] } {
  const values: LeadInput = { ...current };
  const filled: (keyof LeadInput)[] = [];
  const set = <K extends keyof LeadInput>(key: K, value: LeadInput[K]) => {
    if (typeof value !== "string" || !value.trim() || value === current[key]) return;
    values[key] = value;
    filled.push(key);
  };
  set("clientName", draft.clientName.trim());
  set("contactName", draft.contactName.trim() === draft.clientName.trim() ? "" : draft.contactName.trim());
  set("email", draft.email.trim());
  set("phone", formatAuPhone(draft.phone.trim()));
  set("siteAddress", draft.siteAddress.trim());
  if (draft.source !== "other") set("source", draft.source);
  set("proposalType", draft.proposalType);
  set("rooms", roomsToText(roomsFromText([current.rooms, ...draft.rooms].join(", "))));
  set("budget", draft.budget.trim());
  const notes = draft.notes.trim();
  if (notes && !current.notes.includes(notes)) set("notes", current.notes.trim() ? `${current.notes.trim()}\n\n${notes}` : notes);
  return { values, filled };
}

// ----- Rooms -----

export const commonRooms = ["Living Room", "Dining Room", "Kitchen", "Main Bedroom", "Bedroom", "Bathroom", "Ensuite", "Study", "Laundry", "Entry", "Media Room", "Outdoor Area"] as const;

export const hasRoom = (text: string, room: string) => roomsFromText(text).some((r) => r.toLowerCase() === room.toLowerCase());

// Adds the room to the list, or takes it out when it is there already.
export function toggleRoom(text: string, room: string): string {
  const rooms = roomsFromText(text);
  const at = rooms.findIndex((r) => r.toLowerCase() === room.toLowerCase());
  return roomsToText(at >= 0 ? rooms.filter((_, i) => i !== at) : [...rooms, room]);
}

// ----- Answers kept as lines in the notes -----

// The website enquiry form writes its answers as "Timing: Within 3 Months" lines in the notes. The quick choices
// here write the same lines, so a lead reads the same wherever it came from and the AI draft sees them.
export const noteKeys = {
  kind: "Kind of Project",
  budget: "Budget Range",
  timing: "Timing",
} as const;

export const projectKinds = ["New Build", "Renovation", "Furnishing a Home", "Investment Property", "Commercial"] as const;
// label is what is written in the notes, the same as the website form. short is what the segmented choice shows.
const shortBudget: Record<string, string> = { under_10k: "Under 10k", "10k_to_25k": "10 to 25k", "25k_to_50k": "25 to 50k", "50k_to_100k": "50 to 100k", "100k_to_250k": "100 to 250k", over_250k: "250k+" };
export const budgetRanges = enquiryBudgetRanges
  .filter((b) => b.estimateCents !== null)
  .map((b) => ({ label: b.label, short: shortBudget[b.value] ?? b.label, estimateCents: b.estimateCents as number }));
const shortTiming: Record<string, string> = { asap: "ASAP", within_3_months: "Under 3 Months", "3_to_6_months": "3 to 6 Months", "6_to_12_months": "6 to 12 Months", over_12_months: "Over a Year", flexible: "Flexible" };
export const timings = enquiryTimings.map((t) => ({ label: t.label as string, short: shortTiming[t.value] ?? t.label }));

// The suggested fee's reason, said briefly under the figure: "Suggested from 3 rooms at $1,500 a room".
export function feeBasisShort(basis: string): string {
  const core = basis
    .replace(/^Based on\s+/i, "")
    .replace(/,?\s*before GST\.?$/i, "")
    .replace(/\.$/, "")
    .replace(/^the minimum fee/i, "your minimum fee");
  return core ? `Suggested from ${core}` : "Suggested from your fee rules";
}

const lineFor = (key: string) => new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:[ \\t]*(.*)$`, "m");
const anyAnswer = new RegExp(`^(${Object.values(noteKeys).join("|")}):`);

// The value on a "Key: value" line, or null when there is none.
export function noteLine(notes: string, key: string): string | null {
  const found = notes.match(lineFor(key));
  return found ? found[1].trim() : null;
}

// Writes, changes or takes out a "Key: value" line. A line already there is changed where it is. A new one goes
// under any other answers at the end, or after a blank line below the notes.
export function setNoteLine(notes: string, key: string, value: string | null): string {
  const pattern = lineFor(key);
  if (pattern.test(notes)) {
    if (value) return notes.replace(pattern, `${key}: ${value}`);
    return notes
      .replace(new RegExp(`${pattern.source}\\r?\\n?`, "m"), "")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/\s+$/, "");
  }
  if (!value) return notes;
  const line = `${key}: ${value}`;
  const trimmed = notes.replace(/\s+$/, "");
  if (!trimmed) return line;
  const last = trimmed.split("\n").at(-1) ?? "";
  return `${trimmed}${anyAnswer.test(last) ? "\n" : "\n\n"}${line}`;
}

// ----- The proposal before it is written -----

export type FinanceFacts = { gstRegistered: boolean; depositBps: number };

// The proposal this lead would get if it were started now: the studio's standard wording for the type, the
// client's details and the fee the fee rules suggest. The live preview shows it before anything is saved.
export function leadProposalPreview(input: { settings: ProposalSettings; finance: FinanceFacts; lead: LeadInput; type: ProposalType }): { content: AgreementContent; fee: FeeSuggestion } {
  const { settings, finance, lead, type } = input;
  const rooms = roomsFromText(lead.rooms ?? "");
  const budgetCents = (lead.budget ?? "").trim() ? parseMoney(lead.budget) : null;
  const fee = suggestFee({
    rules: settings.feeRules,
    type,
    roomCount: rooms.length,
    budgetCents,
  });
  const content = newAgreementContent({
    settings,
    type,
    facts: {
      clientName: lead.clientName ?? "",
      contactName: lead.contactName ?? "",
      email: lead.email ?? "",
      phone: lead.phone ?? "",
      siteAddress: lead.siteAddress ?? "",
      rooms,
      budgetCents,
    },
    gstRegistered: finance.gstRegistered,
    depositBps: finance.depositBps,
    feeCents: fee.cents,
  });
  return { content, fee };
}

// ----- The proposal while it is edited -----

// Form rows being added or moved can be missing for a moment, so the preview never trips over them.
export function safeAgreementForm(values: Partial<AgreementForm>, base: AgreementContent, fallback: AgreementForm): AgreementForm {
  return {
    ...fallback,
    ...values,
    client: { ...base.client, ...(values.client ?? {}) },
    scope: (values.scope ?? []).filter(Boolean).map((s) => ({ heading: s.heading ?? "", body: s.body ?? "" })),
    clauses: (values.clauses ?? []).filter(Boolean).map((c) => ({
      key: c.key ?? "",
      heading: c.heading ?? "",
      body: c.body ?? "",
      enabled: c.enabled ?? true,
    })),
  } as AgreementForm;
}

export type ProposalCheck = {
  doc: AgreementDocument;
  content: AgreementContent;
  missing: string[];
  unknown: string[];
};

// The document a client would read, and what still stops it being sent.
export function checkProposal(content: AgreementContent, type: ProposalType): ProposalCheck {
  const known = placeholderValues(content, type);
  const texts = [content.projectText, content.feeText, content.scopeIntro, content.deliverables, content.budget.text, ...content.scope.map((s) => s.body), ...content.clauses.filter((c) => c.enabled).map((c) => c.body)];
  return {
    doc: renderAgreement(content, type),
    content,
    missing: missingForSending(content),
    unknown: [...new Set(texts.flatMap((t) => unknownPlaceholders(t, known)))],
  };
}

export const checkForm = (form: AgreementForm, base: AgreementContent) => checkProposal(contentFromForm(form, base), form.type);

// ----- The lead and a proposal already started -----

type AgreementPath = "client.name" | "client.attention" | "client.email" | "client.phone" | "client.address" | "siteAddress" | "rooms" | "budgetAmount";

// When a proposal has been started, the client and project details on the left are still the lead's. A change
// to one of them is copied into the proposal, so the preview follows. Only what changed is copied, so wording the
// designer set on the proposal itself is kept. The client's address follows the site address while they match.
export function agreementUpdatesFromLead(prev: LeadInput, next: LeadInput, current: { clientAddress: string; siteAddress: string }): [AgreementPath, string][] {
  const out: [AgreementPath, string][] = [];
  if (prev.clientName !== next.clientName) out.push(["client.name", next.clientName]);
  if (prev.contactName !== next.contactName || (prev.clientName !== next.clientName && next.contactName)) out.push(["client.attention", next.contactName && next.contactName !== next.clientName ? next.contactName : ""]);
  if (prev.email !== next.email) out.push(["client.email", next.email]);
  if (prev.phone !== next.phone) out.push(["client.phone", next.phone]);
  if (prev.siteAddress !== next.siteAddress) {
    out.push(["siteAddress", next.siteAddress]);
    if (!current.clientAddress.trim() || current.clientAddress === current.siteAddress) out.push(["client.address", next.siteAddress]);
  }
  if (prev.rooms !== next.rooms) out.push(["rooms", next.rooms]);
  if (prev.budget !== next.budget) out.push(["budgetAmount", next.budget]);
  return out;
}

// ----- Proposal Settings -----

export type Readiness = { ready: boolean; missing: string; href: string };

// Whether Proposal Settings have been worked through, and where to go to finish them.
export function proposalReadiness(settings: ProposalSettings): Readiness {
  const open = setupSteps(settings).filter((s) => !s.done);
  if (!open.length) return { ready: true, missing: "", href: "/settings/proposals" };
  return {
    ready: false,
    missing: open[0].missing,
    href: `/settings/proposals?section=${open[0].key}`,
  };
}

// ----- Ready to send -----

export type ChecklistKey = "clientName" | "email" | "site" | "rooms" | "type" | "fee" | "scope";
export type ChecklistItem = { key: ChecklistKey; group: "Client" | "Project" | "Proposal"; label: string; value: string | null; step: WorkspaceStep };

// What the Send step checks before the proposal can go out, grouped the way the steps are. value is null while
// the item is missing. feeCents and scopeSections are null until the proposal has been drafted.
export function sendChecklist(input: { clientName: string; email: string; site: string; rooms: string[]; typeLabel: string | null; feeCents: number | null; scopeSections: number | null }): ChecklistItem[] {
  const text = (v: string) => (v.trim() ? v.trim() : null);
  return [
    { key: "clientName", group: "Client", label: "Client Name", value: text(input.clientName), step: "client" },
    { key: "email", group: "Client", label: "Email", value: text(input.email), step: "client" },
    { key: "site", group: "Client", label: "Site", value: text(input.site), step: "client" },
    { key: "rooms", group: "Project", label: "Rooms", value: input.rooms.length ? input.rooms.join(", ") : null, step: "project" },
    { key: "type", group: "Proposal", label: "Proposal Type", value: input.typeLabel, step: "proposal" },
    { key: "fee", group: "Proposal", label: "Design Fee", value: input.feeCents && input.feeCents > 0 ? `${formatMoney(input.feeCents)} + GST` : null, step: "proposal" },
    { key: "scope", group: "Proposal", label: "Scope Drafted", value: input.scopeSections === null ? null : `${input.scopeSections} ${input.scopeSections === 1 ? "section" : "sections"}`, step: "proposal" },
  ];
}
