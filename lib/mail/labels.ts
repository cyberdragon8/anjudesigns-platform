// Words and colours for project mail, shared by the server, the screens and the tests. Pure.

import type { Accent } from "@/lib/ui/accents";

export const mailViews = [
  { key: "needs_reply", label: "Needs Reply", empty: "Nothing is waiting on a reply from the studio." },
  { key: "waiting", label: "Waiting on Them", empty: "Nothing is waiting on a reply from anyone else." },
  { key: "drafts", label: "Drafts to Approve", empty: "No drafts are waiting. Replies drafted for new client and supplier emails appear here." },
  { key: "scheduled", label: "Scheduled", empty: "Nothing is scheduled to send." },
  { key: "sent", label: "Sent", empty: "Nothing has been sent yet." },
  { key: "sorting", label: "Needs Sorting", empty: "Every email has been filed to a project." },
  { key: "closed", label: "Closed", empty: "No closed conversations yet." },
  { key: "all", label: "All", empty: "No project mail yet." },
] as const;

export type MailView = (typeof mailViews)[number]["key"];

export function isMailView(value: unknown): value is MailView {
  return typeof value === "string" && mailViews.some((v) => v.key === value);
}

export type MailKind = "client" | "supplier" | "trade" | "other";
export const mailKinds: MailKind[] = ["client", "supplier", "trade", "other"];
export const kindLabels: Record<MailKind, string> = { client: "Client", supplier: "Supplier", trade: "Trade", other: "Other" };
export const kindAccents: Record<MailKind, Accent> = { client: "plum", supplier: "clay", trade: "olive", other: "slate" };

export function isMailKind(value: unknown): value is MailKind {
  return typeof value === "string" && (mailKinds as string[]).includes(value);
}

export type MailStatus = "needs_reply" | "waiting" | "closed";
export const statusLabels: Record<MailStatus, string> = { needs_reply: "Needs Reply", waiting: "Waiting on Them", closed: "Closed" };

export type DeliveryStatus = "draft" | "awaiting_approval" | "scheduled" | "sent" | "delivered" | "bounced" | "complained" | "failed";
export const deliveryLabels: Record<DeliveryStatus, string> = {
  draft: "Draft",
  awaiting_approval: "Awaiting Approval",
  scheduled: "Scheduled",
  sent: "Sent",
  delivered: "Delivered",
  bounced: "Bounced",
  complained: "Marked as Spam",
  failed: "Not Sent",
};
export const deliveryTone: Record<DeliveryStatus, "neutral" | "good" | "warn" | "brand"> = {
  draft: "neutral",
  awaiting_approval: "brand",
  scheduled: "neutral",
  sent: "neutral",
  delivered: "good",
  bounced: "warn",
  complained: "warn",
  failed: "warn",
};

/** Moves forward only: a late "delivered" never hides an earlier bounce, and a failure is never forgotten. */
export function nextDeliveryStatus(current: DeliveryStatus | null, incoming: DeliveryStatus): DeliveryStatus {
  const rank: Record<DeliveryStatus, number> = { draft: 0, awaiting_approval: 0, scheduled: 0, sent: 1, delivered: 2, complained: 3, bounced: 4, failed: 4 };
  if (!current) return incoming;
  return rank[incoming] >= rank[current] ? incoming : current;
}

export type MailIntent = "question" | "approval" | "quote" | "delivery_update" | "invoice" | "complaint" | "other";
export const intentLabels: Record<MailIntent, string> = {
  question: "Question",
  approval: "Approval",
  quote: "Quote",
  delivery_update: "Delivery Update",
  invoice: "Invoice",
  complaint: "Complaint",
  other: "General",
};
export const mailIntents = Object.keys(intentLabels) as MailIntent[];

export const tradeTypes = ["Builder", "Electrician", "Painter", "Plumber", "Joiner", "Upholsterer", "Installer", "Tiler", "Carpenter", "Landscaper", "Other"] as const;

/** "In 3 days" style choices for following up and snoozing. */
export const followUpChoices = [1, 2, 3, 5, 7, 14] as const;
