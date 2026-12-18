// Which invoices a client sees and which still need paying. Pure, so it can be tested.

/** Invoices a client is shown: issued ones only. Drafts, including drafts waiting in Xero, and voided ones are never shown. */
export const isIssued = (i: { status: string; xeroStatus: string | null }) => i.status !== "draft" && i.status !== "voided" && i.xeroStatus !== "DRAFT" && i.xeroStatus !== "SUBMITTED";

/** Something is still to pay on it. */
export const isOwing = (i: { status: string; totalCents: number; paidCents: number }) => i.status !== "paid" && i.totalCents - i.paidCents > 0;

/** Still owing after its due date. today is YYYY-MM-DD in the studio's time zone. */
export const isOverdue = (i: { status: string; totalCents: number; paidCents: number; dueDate: string }, today: string) => isOwing(i) && i.dueDate < today;
