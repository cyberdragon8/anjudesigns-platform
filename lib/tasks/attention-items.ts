// The shape and order of the Needs Attention list. Pure, so the order can be tested and the list can be drawn anywhere.

export const attentionKinds = ["overdue", "today", "approval", "supplier"] as const;
export type AttentionKind = (typeof attentionKinds)[number];
export const attentionLabels: Record<AttentionKind, string> = { overdue: "Overdue", today: "Due Today", approval: "Client Approval", supplier: "Waiting on a Supplier" };

export type AttentionItem = {
  /** Stable across loads, such as "task:<id>". */
  id: string;
  kind: AttentionKind;
  title: string;
  detail: string;
  projectName: string;
  href: string;
  /** How many days it has been overdue or waiting. */
  days: number;
};

/** Overdue first, then due today, then approvals, then suppliers. Within a kind, whatever has waited longest comes first. */
export function attentionOrder(items: AttentionItem[]): AttentionItem[] {
  return [...items].sort((a, b) => attentionKinds.indexOf(a.kind) - attentionKinds.indexOf(b.kind) || b.days - a.days || a.title.localeCompare(b.title));
}

/** How many of each kind, for the line under the heading. */
export function attentionCounts(items: AttentionItem[]): Record<AttentionKind, number> {
  const counts: Record<AttentionKind, number> = { overdue: 0, today: 0, approval: 0, supplier: 0 };
  for (const item of items) counts[item.kind]++;
  return counts;
}
