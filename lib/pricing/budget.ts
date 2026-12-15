import { splitGst } from "./money";

export type BudgetSummary = {
  hasBudget: boolean;
  incGst: number;
  exGst: number;
  gst: number;
  // Room allocations are entered on the same basis as the project budget.
  allocated: number;
  unallocated: number;
  overAllocated: boolean;
  targetMargin: number;
  // The most the studio can spend with suppliers (before GST) and still hit its target margin.
  maxTradeSpend: number;
};

export function summariseBudget(input: {
  budgetCents: number | null;
  gstInclusive: boolean;
  targetMarginBps: number;
  roomBudgets: (number | null)[];
}): BudgetSummary {
  const allocated = input.roomBudgets.reduce<number>((sum, b) => sum + (b ?? 0), 0);
  if (input.budgetCents == null) {
    return { hasBudget: false, incGst: 0, exGst: 0, gst: 0, allocated, unallocated: 0, overAllocated: false, targetMargin: 0, maxTradeSpend: 0 };
  }
  const { exGst, gst, incGst } = splitGst(input.budgetCents, input.gstInclusive);
  const targetMargin = Math.round((exGst * input.targetMarginBps) / 10000);
  const unallocated = input.budgetCents - allocated;
  return {
    hasBudget: true,
    incGst,
    exGst,
    gst,
    allocated,
    unallocated,
    overAllocated: unallocated < 0,
    targetMargin,
    maxTradeSpend: exGst - targetMargin,
  };
}
