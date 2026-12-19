import { redactPrivateLinks } from "@/lib/mail/codes";
import { defaultSubscribed, MARKETING_CONSENT, type ConsentSource, type MessageKind } from "./kinds";

// The rules for whether a message may go, what is kept of it, and how its status moves. Pure and unit tested.

// ---------- May it be sent ----------

export type SkipReason = "unsubscribed" | "not_opted_in" | "suppressed_bounced" | "suppressed_complained" | "no_consent" | "preferences_unavailable";

export const skipLabels: Record<SkipReason, string> = {
  unsubscribed: "Not Sent, Unsubscribed",
  not_opted_in: "Not Sent, Not Turned On",
  suppressed_bounced: "Not Sent, Address Bounced",
  suppressed_complained: "Not Sent, Marked as Spam",
  no_consent: "Not Sent, No Consent Recorded",
  preferences_unavailable: "Not Sent, Choices Could Not Be Checked",
};

export type RecipientState = {
  /** The person's choice for this kind, when they have made one. */
  choice: boolean | null;
  /** Their choice for every optional message on this channel, when they have made one. */
  all: boolean | null;
  /** A choice made in the older stores, before choices were kept in one place. */
  legacy: boolean | null;
  /** Set when mail to the address bounced or was marked as spam. */
  flag: "bounced" | "complained" | null;
  consent: ConsentSource | null;
};

export const noState: RecipientState = { choice: null, all: null, legacy: null, flag: null, consent: null };

export type Decision = { send: true } | { send: false; reason: SkipReason };

/**
 * Service messages always go. An optional message goes only when the address has not bounced or complained, the
 * person has not opted out of it or of everything, and the kind's consent rule is met.
 */
export function decide(kind: MessageKind, state: RecipientState): Decision {
  if (kind.class === "service") return { send: true };
  if (state.flag === "bounced") return { send: false, reason: "suppressed_bounced" };
  if (state.flag === "complained") return { send: false, reason: "suppressed_complained" };
  if (state.all === false) return { send: false, reason: "unsubscribed" };
  const choice = state.choice ?? state.legacy;
  if (choice === false) return { send: false, reason: "unsubscribed" };
  if (choice === true) return { send: true };
  // Marketing needs the person to have asked for it. Asking to be contacted about an enquiry is not that.
  if (kind.consent === "express") return state.consent === MARKETING_CONSENT ? { send: true } : { send: false, reason: "no_consent" };
  return defaultSubscribed(kind) ? { send: true } : { send: false, reason: "not_opted_in" };
}

/** Whether the switch for a kind shows as on in the preference centre. */
export function isSubscribed(kind: MessageKind, state: RecipientState): boolean {
  return decide(kind, { ...state, flag: null }).send;
}

// ---------- The log ----------

export type LogStatus = "queued" | "sent" | "delivered" | "bounced" | "complained" | "failed" | "skipped";
export const logStatuses: LogStatus[] = ["queued", "sent", "delivered", "bounced", "complained", "failed", "skipped"];
export const logStatusLabels: Record<LogStatus, string> = { queued: "Queued", sent: "Sent", delivered: "Delivered", bounced: "Bounced", complained: "Marked as Spam", failed: "Not Sent", skipped: "Not Sent" };
export const logStatusTone: Record<LogStatus, "neutral" | "good" | "warn"> = { queued: "neutral", sent: "neutral", delivered: "good", bounced: "warn", complained: "warn", failed: "warn", skipped: "neutral" };

export function isLogStatus(value: unknown): value is LogStatus {
  return typeof value === "string" && (logStatuses as string[]).includes(value);
}

/** The words shown for a row: a skipped message says why. */
export function statusLabel(status: string, skipReason?: string | null): string {
  if (status === "skipped" && skipReason && skipReason in skipLabels) return skipLabels[skipReason as SkipReason];
  return isLogStatus(status) ? logStatusLabels[status] : status;
}

const rank: Record<LogStatus, number> = { queued: 0, sent: 1, delivered: 2, complained: 3, bounced: 4, failed: 4, skipped: 9 };

/**
 * Moves forward only. A late "delivered" never hides a bounce, a failure is never forgotten, and a message that
 * was skipped was never sent so nothing can change it.
 */
export function nextLogStatus(current: LogStatus, incoming: LogStatus): LogStatus {
  if (current === "skipped") return "skipped";
  if (incoming === "skipped") return current === "queued" ? "skipped" : current;
  return rank[incoming] >= rank[current] ? incoming : current;
}

export type LogEvent = { status: string; at: string; detail?: string | null };

/** Adds a step to the timeline, unless the same step is already its last entry (providers repeat updates). */
export function addEvent(events: LogEvent[], status: LogStatus, at: Date, detail?: string | null): LogEvent[] {
  const last = events.at(-1);
  if (last && last.status === status && (last.detail ?? null) === (detail ?? null)) return events;
  return [...events, { status, at: at.toISOString(), ...(detail ? { detail: detail.slice(0, 300) } : {}) }];
}

export const EMAIL_LOG_RETENTION_MONTHS = 12;

/** Log entries from before this moment are due to be deleted. */
export function emailLogRetentionCutoff(now: Date = new Date()): Date {
  const cutoff = new Date(now.getTime());
  cutoff.setUTCMonth(cutoff.getUTCMonth() - EMAIL_LOG_RETENTION_MONTHS);
  return cutoff;
}

// ---------- What is kept of a message ----------

const MAX_TEXT = 50_000;
const MAX_HTML = 200_000;

/** Takes anything that looks like a one time code out of a line of text. */
export function redactCodes(text: string): string {
  return text.replace(/\b\d{6,8}\b/g, "[code removed]");
}

/**
 * The copy of a message that is safe to keep. A message with a one time code keeps no wording at all and its
 * subject loses the code. Every other message has private links, such as a signing or unsubscribe link, taken
 * out of both the text and the HTML.
 */
export function redactForLog(kind: MessageKind, message: { subject: string; text: string; html?: string | null }): { subject: string; text: string | null; html: string | null } {
  if (kind.sensitive === "code") {
    return { subject: redactCodes(message.subject).replace(/^\[code removed\]\s+Is\s+/i, "").replace(/\s+/g, " ").trim().slice(0, 300), text: `${kind.name} sent. The code is not kept.`, html: null };
  }
  return {
    subject: message.subject.replace(/\s+/g, " ").trim().slice(0, 300),
    text: redactPrivateLinks(message.text).slice(0, MAX_TEXT),
    html: message.html ? redactPrivateLinks(message.html).slice(0, MAX_HTML) : null,
  };
}

// ---------- Text messages ----------

export const SMS_STOP_LINE = "Reply STOP to opt out";
const SMS_MAX = 459;

/** A text always starts with the studio's name, and an optional one ends with how to opt out. */
export function composeSms(studioName: string, content: string, optional: boolean): string {
  const name = studioName.replace(/\s+/g, " ").trim();
  let body = content.replace(/\s+/g, " ").trim();
  if (name && !body.toLowerCase().startsWith(name.toLowerCase())) body = `${name}: ${body}`;
  if (!optional) return body.slice(0, SMS_MAX);
  const tail = ` ${SMS_STOP_LINE}`;
  return `${body.slice(0, SMS_MAX - tail.length - 1).replace(/[.\s]+$/, "")}.${tail}`;
}

/** Whether a received text is asking to stop. */
export function isStopMessage(text: string): boolean {
  return /^\s*(stop|stopall|unsubscribe|opt\s?out|cancel|end|quit)\b/i.test(text);
}
