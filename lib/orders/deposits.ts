// Supplier deposits and balances on purchase orders, and the client's share that must be paid before ordering.
// Pure functions: the order screen, the Supplier Payments list, the cash flow forecast and the tests share them.
// All money is integer cents, at trade cost including GST.

export type DepositKind = "percent" | "amount";
export type BalanceDueWhen = "before_dispatch" | "on_delivery";
export const balanceDueWhenLabels: Record<BalanceDueWhen, string> = { before_dispatch: "Before Dispatch", on_delivery: "On Delivery" };

export type DepositTerms = {
  customOrder: boolean;
  depositKind: DepositKind;
  depositBps: number;
  depositAmountCents: number;
  depositPaidCents: number;
  balanceDueWhen: BalanceDueWhen;
  /** A date agreed with the supplier, or null to work it out from the order's dates. */
  balanceDueDate: string | null;
  balancePaidCents: number;
};

export type DeliveryDefaults = { customDepositBps: number; standardDepositBps: number; clientShareBps: number };
/** Half up front on custom and made to order goods, nothing on stock items, and half of the client's price before ordering. */
export const defaultDeliverySettings: DeliveryDefaults = { customDepositBps: 5000, standardDepositBps: 0, clientShareBps: 5000 };

const bpsOk = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10_000;

export function deliverySettingsFrom(row: Partial<DeliveryDefaults> | null | undefined): DeliveryDefaults {
  const d = defaultDeliverySettings;
  return { customDepositBps: bpsOk(row?.customDepositBps) ? row.customDepositBps : d.customDepositBps, standardDepositBps: bpsOk(row?.standardDepositBps) ? row.standardDepositBps : d.standardDepositBps, clientShareBps: bpsOk(row?.clientShareBps) ? row.clientShareBps : d.clientShareBps };
}

/** The terms assumed for an order nobody has entered terms for yet. */
export function defaultTerms(defaults: DeliveryDefaults, customOrder = false): DepositTerms {
  return { customOrder, depositKind: "percent", depositBps: customOrder ? defaults.customDepositBps : defaults.standardDepositBps, depositAmountCents: 0, depositPaidCents: 0, balanceDueWhen: "before_dispatch", balanceDueDate: null, balancePaidCents: 0 };
}

export const shareOfCents = (cents: number, bps: number) => Math.round((cents * bps) / 10_000);

/** The deposit the supplier wants, never more than the order is worth. */
export function depositRequired(totalCents: number, terms: Pick<DepositTerms, "depositKind" | "depositBps" | "depositAmountCents">) {
  const wanted = terms.depositKind === "amount" ? terms.depositAmountCents : shareOfCents(totalCents, terms.depositBps);
  return Math.max(0, Math.min(totalCents, wanted));
}

/**
 * When the balance falls due: the agreed date if there is one, otherwise the earliest ship date for Before Dispatch,
 * or the latest delivery date for On Delivery. Null when no date is known yet.
 */
export function balanceDueOn(terms: Pick<DepositTerms, "balanceDueWhen" | "balanceDueDate">, dates: { ship: (string | null | undefined)[]; delivery: (string | null | undefined)[] }): string | null {
  if (terms.balanceDueDate) return terms.balanceDueDate;
  const known = (list: (string | null | undefined)[]) => list.filter((d): d is string => Boolean(d)).sort();
  const ship = known(dates.ship);
  const delivery = known(dates.delivery);
  if (terms.balanceDueWhen === "before_dispatch") return ship[0] ?? delivery[0] ?? null;
  return delivery.at(-1) ?? null;
}

export type DepositState = "deposit_due" | "deposit_paid" | "balance_due" | "paid_in_full";
export const depositStateLabels: Record<DepositState, string> = { deposit_due: "Deposit Due", deposit_paid: "Deposit Paid", balance_due: "Balance Due", paid_in_full: "Paid in Full" };

export type DepositPosition = {
  totalCents: number;
  requiredCents: number;
  /** Everything paid to the supplier on this order. Payments recorded here, or on its bill in Xero when that is more. */
  paidCents: number;
  depositOwingCents: number;
  balanceOwingCents: number;
  state: DepositState;
};

/**
 * Where an order stands with its supplier. Deposit Due until the deposit is covered, then Deposit Paid until the
 * balance falls due, then Balance Due, and Paid in Full once the whole order is paid.
 */
export function depositPosition(input: { totalCents: number; terms: DepositTerms; billPaidCents?: number; balanceDue: string | null; today: string }): DepositPosition {
  const { totalCents, terms } = input;
  const requiredCents = depositRequired(totalCents, terms);
  const paidCents = Math.min(totalCents, Math.max(terms.depositPaidCents + terms.balancePaidCents, input.billPaidCents ?? 0));
  const depositOwingCents = Math.max(0, requiredCents - paidCents);
  const balanceOwingCents = Math.max(0, totalCents - Math.max(paidCents, requiredCents));
  const state: DepositState =
    totalCents > 0 && paidCents >= totalCents ? "paid_in_full" : depositOwingCents > 0 ? "deposit_due" : requiredCents > 0 && (!input.balanceDue || input.balanceDue > input.today) ? "deposit_paid" : "balance_due";
  return { totalCents, requiredCents, paidCents, depositOwingCents, balanceOwingCents, state };
}

export type OrderForPayments = {
  requestId: string;
  projectId: string;
  projectName: string;
  supplierId: string;
  supplierName: string;
  poNumber: string | null;
  totalCents: number;
  terms: DepositTerms;
  billPaidCents: number;
  /** The day the order was sent, when its deposit falls due. */
  orderedOn: string;
  balanceDue: string | null;
};

export type PaymentDue = {
  requestId: string;
  projectId: string;
  projectName: string;
  supplierId: string;
  supplierName: string;
  poNumber: string | null;
  kind: "deposit" | "balance";
  amountCents: number;
  /** Null when the balance has no date yet. */
  dueDate: string | null;
};

/** What is still to pay on one order: the unpaid part of the deposit, due when ordered, and the unpaid balance. */
export function paymentsFor(order: OrderForPayments, today: string): PaymentDue[] {
  const position = depositPosition({ totalCents: order.totalCents, terms: order.terms, billPaidCents: order.billPaidCents, balanceDue: order.balanceDue, today });
  const base = { requestId: order.requestId, projectId: order.projectId, projectName: order.projectName, supplierId: order.supplierId, supplierName: order.supplierName, poNumber: order.poNumber };
  const due: PaymentDue[] = [];
  if (position.depositOwingCents > 0) due.push({ ...base, kind: "deposit", amountCents: position.depositOwingCents, dueDate: order.orderedOn });
  if (position.balanceOwingCents > 0) due.push({ ...base, kind: "balance", amountCents: position.balanceOwingCents, dueDate: order.balanceDue });
  return due;
}

const byDate = (a: PaymentDue, b: PaymentDue) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.supplierName.localeCompare(b.supplierName);

/** Every payment still owed to suppliers across the orders given, soonest first, undated last. */
export const allPaymentsDue = (orders: OrderForPayments[], today: string) => orders.flatMap((o) => paymentsFor(o, today)).sort(byDate);

/** Payments falling due from one day to another, both included. Undated balances are left out. */
export const paymentsDueBetween = (payments: PaymentDue[], from: string, to: string) => payments.filter((p) => p.dueDate != null && p.dueDate >= from && p.dueDate <= to);

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The Sunday that ends the week a day is in. Weeks run Monday to Sunday. */
export function endOfWeek(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, (7 - day) % 7);
}

export type PaymentBuckets = { overdue: PaymentDue[]; thisWeek: PaymentDue[]; nextWeek: PaymentDue[]; later: PaymentDue[]; undated: PaymentDue[] };

/** Splits what is owed into overdue, this week, next week, later, and balances with no date yet. */
export function bucketPayments(payments: PaymentDue[], today: string): PaymentBuckets {
  const thisEnd = endOfWeek(today);
  const nextEnd = addDays(thisEnd, 7);
  const buckets: PaymentBuckets = { overdue: [], thisWeek: [], nextWeek: [], later: [], undated: [] };
  for (const p of [...payments].sort(byDate)) {
    if (p.dueDate == null) buckets.undated.push(p);
    else if (p.dueDate < today) buckets.overdue.push(p);
    else if (p.dueDate <= thisEnd) buckets.thisWeek.push(p);
    else if (p.dueDate <= nextEnd) buckets.nextWeek.push(p);
    else buckets.later.push(p);
  }
  return buckets;
}

export const sumPayments = (payments: PaymentDue[]) => payments.reduce((sum, p) => sum + p.amountCents, 0);

export type ClientShare = { requiredCents: number; receivedCents: number; shortfallCents: number; ok: boolean };

/**
 * Whether the client has paid enough for an order to be placed. They must have paid their share (half by default)
 * of the client price of everything already ordered plus this order. Figures come from invoices and payments.
 */
export function clientShareCheck(input: { shareBps: number; placedSellCents: number; thisOrderSellCents: number; receivedCents: number }): ClientShare {
  const requiredCents = shareOfCents(input.placedSellCents + input.thisOrderSellCents, input.shareBps);
  const shortfallCents = Math.max(0, requiredCents - input.receivedCents);
  return { requiredCents, receivedCents: input.receivedCents, shortfallCents, ok: shortfallCents === 0 };
}

/** The client price of a set of order lines: each line's quantity at the item's current client price, when it has one. */
export function sellValue(lines: { slotId: string | null; quantity: number }[], sellBySlot: Map<string, number>) {
  return lines.reduce((sum, l) => sum + (l.slotId ? (sellBySlot.get(l.slotId) ?? 0) : 0) * l.quantity, 0);
}
