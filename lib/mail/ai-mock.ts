// The deterministic stand ins for AI, used when AI_MOCK=1 (tests and local work without AI access) and as the
// fallback when AI is unavailable. They follow the same rules as the real thing: Australian spelling, no dashes,
// and nothing is ever sent without a person approving it. Pure functions, unit tested.

import type { MailIntent, MailKind } from "./labels";
import { firstName } from "./merge";

export type OrderLineRef = { id: string; productName: string; status: string };
export type SuggestedAction = { kind: "mark_backordered" | "delivery_date" | "open_order" | "open_money" | "open_presentation" | "follow_up" | "close"; label: string; lineId?: string; note?: string; days?: number };
export type MailAnalysis = { intent: MailIntent; summary: string; actions: SuggestedAction[] };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The first date mentioned, such as "20 March" or "20/3", as "20 Mar". */
export function mentionedDate(text: string): string | null {
  const named = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/i);
  if (named) return `${Number(named[1])} ${named[2][0].toUpperCase()}${named[2].slice(1, 3).toLowerCase()}`;
  const slash = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/);
  if (slash && Number(slash[2]) >= 1 && Number(slash[2]) <= 12 && Number(slash[1]) >= 1 && Number(slash[1]) <= 31) return `${Number(slash[1])} ${MONTHS[Number(slash[2]) - 1].slice(0, 3)}`;
  return null;
}

/** A lead time such as "6 weeks" or "4 to 6 weeks". */
export function mentionedLeadTime(text: string): string | null {
  const m = text.match(/\b(\d{1,2})(?:\s*(?:to|-|or)\s*(\d{1,2}))?\s*(weeks?|wks?|days?)\b/i);
  if (!m) return null;
  const unit = /^d/i.test(m[3]) ? "days" : "weeks";
  return m[2] ? `${m[1]} to ${m[2]} ${unit}` : `${m[1]} ${Number(m[1]) === 1 ? unit.slice(0, -1) : unit}`;
}

export function classifyIntent(subject: string, text: string): MailIntent {
  const t = `${subject}\n${text}`.toLowerCase();
  if (/disappoint|unhappy|not happy|complain|damaged|broken|scratched|faulty|unacceptable|wrong (colour|color|size|item)/.test(t)) return "complaint";
  if (/\binvoice|payment|remittance|receipt|amount due|overdue/.test(t)) return "invoice";
  if (/deliver|back ?order|lead time|\beta\b|dispatch|shipping|arriv|in stock|out of stock/.test(t)) return "delivery_update";
  if (/\bquote|quotation|pricing|price list|estimate/.test(t)) return "quote";
  if (/approve|go ahead|happy to proceed|sounds good|love (it|them)|we are happy with|confirmed/.test(t)) return "approval";
  if (t.includes("?")) return "question";
  return "other";
}

const sentences = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

export function mockAnalysis(input: { subject: string; text: string; kind: MailKind; lines?: OrderLineRef[]; hasOrder?: boolean; hasInvoice?: boolean; hasPresentation?: boolean }): MailAnalysis {
  const intent = classifyIntent(input.subject, input.text);
  const lower = input.text.toLowerCase();
  const actions: SuggestedAction[] = [];
  const date = mentionedDate(input.text);
  const lead = mentionedLeadTime(input.text);
  const mentions = (name: string) => {
    const words = name.toLowerCase().split(/[\s,]+/).filter((w) => w.length > 2);
    return words.length > 0 && words.slice(0, 3).every((w) => lower.includes(w));
  };
  if (/back ?order|out of stock|not in stock/.test(lower)) {
    for (const line of input.lines ?? []) {
      if (line.status !== "backordered" && mentions(line.productName)) actions.push({ kind: "mark_backordered", label: `Mark ${line.productName} as On Back Order`, lineId: line.id, note: lead ? `Back order, about ${lead}` : "Back order" });
    }
  }
  if (date && (intent === "delivery_update" || /deliver/.test(lower)) && input.lines?.length) actions.push({ kind: "delivery_date", label: `Add Delivery Date ${date} to the Order`, note: `Delivery expected ${date}` });
  if (input.hasOrder && !actions.length && intent === "delivery_update") actions.push({ kind: "open_order", label: "Open the Order" });
  if (intent === "invoice" && input.hasInvoice !== false) actions.push({ kind: "open_money", label: "Open Invoices" });
  if (intent === "approval" && input.hasPresentation) actions.push({ kind: "open_presentation", label: "Open the Presentation" });
  actions.push({ kind: "follow_up", label: "Follow Up in 3 Days", days: 3 });

  const first = sentences(input.text)[0] ?? "";
  const who = input.kind === "client" ? "The client" : input.kind === "supplier" ? "The supplier" : input.kind === "trade" ? "The tradesperson" : "The sender";
  const summary = `${who} wrote about ${input.subject.replace(/\s+/g, " ").trim() || "the project"}.${first ? ` ${first.slice(0, 220)}` : ""}`;
  return { intent, summary: noDashes(summary), actions: actions.slice(0, 4) };
}

const replies: Record<MailIntent, { client: string; supplier: string }> = {
  question: { client: "Let me check the details and come back to you with an answer shortly.", supplier: "Let me check on our side and come back to you shortly." },
  approval: { client: "That is wonderful to hear. We will get things moving and keep you posted on the next steps.", supplier: "Thank you for confirming. We will let you know if anything changes on our side." },
  quote: { client: "We will put the pricing together and send it through to you shortly.", supplier: "Thank you for the quote. We will review it and confirm with you shortly." },
  delivery_update: { client: "Thank you for letting us know. We will keep an eye on the delivery and confirm the timing with you.", supplier: "Thank you for the update. We have noted the new timing against the order and will let you know if we need anything else." },
  invoice: { client: "Thank you for letting us know. We will check the invoice details and come back to you shortly.", supplier: "Thank you for the invoice. We will check it against the order and arrange payment in line with our terms." },
  complaint: { client: "I am so sorry to hear this. We will look into it straight away and come back to you today with a plan to put it right.", supplier: "Thank you for letting us know. Could you please confirm how you would like to resolve this, and the timing?" },
  other: { client: "Thank you for your note. We will take a look and come back to you shortly.", supplier: "Thank you for your email. We will take a look and come back to you shortly." },
};

/** A short reply in the studio's voice, ending with a sign off. The signature is added when it is sent. */
export function mockDraftReply(input: { senderName: string | null; kind: MailKind; intent: MailIntent; projectName: string | null }): { body: string } {
  const name = firstName(input.senderName);
  const hello = name && !name.includes("@") ? `Hi ${name},` : "Hello,";
  const line = input.kind === "client" ? replies[input.intent].client : replies[input.intent].supplier;
  const about = input.projectName ? ` about ${input.projectName}` : "";
  return { body: noDashes(`${hello}\n\nThank you for your email${about}. ${line}\n\nKind regards,`) };
}

/** One paragraph about a whole thread. */
export function mockThreadSummary(input: { subject: string; messages: { direction: "in" | "out" | "note"; fromName: string | null; text: string }[] }): string {
  const mail = input.messages.filter((m) => m.direction !== "note");
  const inbound = mail.filter((m) => m.direction === "in");
  const latest = inbound.at(-1) ?? mail.at(-1);
  const people = [...new Set(inbound.map((m) => m.fromName).filter(Boolean))].slice(0, 3).join(", ");
  const count = `${mail.length} ${mail.length === 1 ? "email" : "emails"}`;
  const first = latest ? sentences(latest.text)[0]?.slice(0, 200) : "";
  return noDashes(`${count}${people ? ` with ${people}` : ""} about ${input.subject}.${first ? ` Latest: ${first}` : ""}`);
}

export type ProjectCandidate = { id: string; name: string; code: string | null; clientName: string | null; clientEmail: string | null; address: string | null };

/** The project an unsorted email most likely belongs to, by what it mentions. Null when nothing points anywhere. */
export function mockSuggestProject(mail: { subject: string; text: string; fromEmail: string; fromName: string | null }, projects: ProjectCandidate[]): { projectId: string; reason: string } | null {
  const hay = `${mail.subject}\n${mail.text}\n${mail.fromName ?? ""}`.toLowerCase();
  const words = (v: string | null) => (v ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  let best: { projectId: string; reason: string; score: number } | null = null;
  for (const p of projects) {
    let score = 0;
    let reason = "";
    if (p.code && hay.includes(p.code.toLowerCase())) [score, reason] = [score + 10, `It mentions the project code ${p.code}.`];
    if (p.clientEmail && mail.fromEmail.toLowerCase() === p.clientEmail.toLowerCase()) [score, reason] = [score + 8, reason || `It is from ${p.clientName ?? "the client"}, the client on this project.`];
    const nameHits = words(p.name).filter((w) => hay.includes(w)).length;
    if (nameHits) [score, reason] = [score + 3 * nameHits, reason || `It mentions ${p.name}.`];
    const clientHits = words(p.clientName).filter((w) => hay.includes(w)).length;
    if (clientHits) [score, reason] = [score + 2 * clientHits, reason || `It mentions ${p.clientName}.`];
    const addressHits = words(p.address).filter((w) => hay.includes(w)).length;
    if (addressHits) [score, reason] = [score + addressHits, reason || "It mentions the site address."];
    if (score > 0 && (!best || score > best.score)) best = { projectId: p.id, reason, score };
  }
  return best ? { projectId: best.projectId, reason: best.reason } : null;
}

/** AI copy must never use em or en dashes. Spaced hyphens used as dashes become commas. */
export function noDashes(text: string): string {
  return text.replace(/\s*[\u2013\u2014]\s*/g, ", ").replace(/ - /g, ", ");
}
