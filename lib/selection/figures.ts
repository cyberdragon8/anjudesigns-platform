import { splitGst } from "@/lib/pricing/money";
import { tradeCost, type PricingRule, type TradeCost } from "@/lib/pricing/trade";

// Money figures for one product option on a schedule. Pure functions, integer cents.
// Supplier prices include GST. Margin is always reported before GST, to match the project's target margin.

export type OptionFigures = {
  // What the client pays for one, including GST. The studio sells at retail.
  sellCents: number | null;
  // What the studio pays the supplier for one, including GST.
  costCents: number | null;
  marginExGstCents: number | null;
  basis: TradeCost["basis"];
};

export function optionFigures(input: { retailCents: number | null; tradeCents: number | null; brand: string | null; category: string | null; supplierDiscountBps: number; rules: PricingRule[] }): OptionFigures {
  const cost = tradeCost(input);
  const sellCents = input.retailCents;
  const marginExGstCents = sellCents == null || cost.costCents == null ? null : splitGst(sellCents, true).exGst - splitGst(cost.costCents, true).exGst;
  return { sellCents, costCents: cost.costCents, marginExGstCents, basis: cost.basis };
}

// The amount that counts against a budget. Budgets entered before GST are compared with prices before GST.
export const againstBudget = (sellCents: number, budgetIncludesGst: boolean) => (budgetIncludesGst ? sellCents : splitGst(sellCents, true).exGst);

export type Totals = { items: number; sellCents: number; costCents: number; marginExGstCents: number; sellExGstCents: number };
export const emptyTotals = (): Totals => ({ items: 0, sellCents: 0, costCents: 0, marginExGstCents: 0, sellExGstCents: 0 });

export function addToTotals(totals: Totals, figures: OptionFigures, quantity: number) {
  if (figures.sellCents == null || figures.costCents == null || figures.marginExGstCents == null) return;
  totals.items += quantity;
  totals.sellCents += figures.sellCents * quantity;
  totals.costCents += figures.costCents * quantity;
  totals.marginExGstCents += figures.marginExGstCents * quantity;
  totals.sellExGstCents += splitGst(figures.sellCents, true).exGst * quantity;
}

export const marginBps = (totals: Totals) => (totals.sellExGstCents > 0 ? Math.round((totals.marginExGstCents * 10000) / totals.sellExGstCents) : null);
