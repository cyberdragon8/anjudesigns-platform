// The pure parts of price and stock alerts: what counts as a change worth an alert, and what a price change
// does to the room and project budget and to margin. Money is in integer cents, prices include GST.

import type { PricingRule } from "@/lib/pricing/trade";
import { againstBudget, optionFigures, type SellPolicy } from "@/lib/selection/figures";

export const alertKinds = ["price", "discontinued", "out_of_stock"] as const;
export type AlertKind = (typeof alertKinds)[number];
export const alertStatuses = ["open", "accepted", "swapped", "dismissed"] as const;
export type AlertStatus = (typeof alertStatuses)[number];

export const alertKindLabels: Record<AlertKind, string> = { price: "Price Changed", discontinued: "Discontinued", out_of_stock: "Out of Stock" };
export const alertStatusLabels: Record<AlertStatus, string> = { open: "Open", accepted: "New Price Accepted", swapped: "Swapped", dismissed: "Dismissed" };

export type ProductState = { retailCents: number | null; tradeCents: number | null; available: boolean; discontinued: boolean };

/**
 * Which alerts a change from one state to another deserves. Going discontinued outranks going out of stock,
 * and either outranks a price change, since the price of something that cannot be bought does not matter.
 */
export function alertsForChange(before: ProductState, after: ProductState): AlertKind[] {
  if (after.discontinued && !before.discontinued) return ["discontinued"];
  if (after.discontinued) return [];
  if (!after.available && before.available) return ["out_of_stock"];
  if (!after.available) return [];
  const priceMoved = before.retailCents !== after.retailCents || before.tradeCents !== after.tradeCents;
  // A first price is not a change.
  const hadPrice = before.retailCents != null || before.tradeCents != null;
  return priceMoved && hadPrice ? ["price"] : [];
}

export type PricingContext = { brand: string | null; category: string | null; supplierDiscountBps: number; rules: PricingRule[]; policy: SellPolicy; overrideCents: number | null };

export type AlertEffect = {
  /** What the client pays for one, before and after. Null when it cannot be worked out. */
  oldSellCents: number | null;
  newSellCents: number | null;
  /** The change for the whole line (price times quantity), on the same GST basis as the budget. Positive costs more. */
  budgetDeltaCents: number;
  /** Change in the studio's margin before GST for the whole line. Studio only. */
  marginDeltaCents: number | null;
  /** Room and project spend after the change, against their budgets. Null where no budget is set. */
  room: BudgetAfter | null;
  project: BudgetAfter | null;
};
export type BudgetAfter = { budgetCents: number; spentCents: number; overByCents: number; wasOver: boolean };

const after = (budgetCents: number | null, spentNowCents: number, deltaCents: number, applied: boolean): BudgetAfter | null => {
  if (budgetCents == null) return null;
  // The schedule reads live prices, so current spend already includes the new price once the import has run.
  const spentCents = applied ? spentNowCents : spentNowCents + deltaCents;
  const before = spentCents - deltaCents;
  return { budgetCents, spentCents, overByCents: Math.max(0, spentCents - budgetCents), wasOver: before > budgetCents };
};

/**
 * What a price change does to the budget and margin of the line it is selected on.
 * `spent` figures are what the room and project have selected right now, on the budget's GST basis.
 * `applied` says whether those figures already include the new price (true once the import has saved it).
 */
export function alertEffect(input: {
  oldRetailCents: number | null;
  newRetailCents: number | null;
  oldTradeCents: number | null;
  newTradeCents: number | null;
  quantity: number;
  pricing: PricingContext;
  gstInclusive: boolean;
  roomBudgetCents: number | null;
  roomSpentCents: number;
  projectBudgetCents: number | null;
  projectSpentCents: number;
  applied?: boolean;
}): AlertEffect {
  const figures = (retailCents: number | null, tradeCents: number | null) => optionFigures({ retailCents, tradeCents, ...input.pricing });
  const was = figures(input.oldRetailCents, input.oldTradeCents);
  const now = figures(input.newRetailCents, input.newTradeCents);
  const each = was.sellCents != null && now.sellCents != null ? againstBudget(now.sellCents, input.gstInclusive) - againstBudget(was.sellCents, input.gstInclusive) : 0;
  const budgetDeltaCents = each * input.quantity;
  const marginDeltaCents = was.marginExGstCents != null && now.marginExGstCents != null ? (now.marginExGstCents - was.marginExGstCents) * input.quantity : null;
  const applied = input.applied ?? true;
  return {
    oldSellCents: was.sellCents,
    newSellCents: now.sellCents,
    budgetDeltaCents,
    marginDeltaCents,
    room: after(input.roomBudgetCents, input.roomSpentCents, budgetDeltaCents, applied),
    project: after(input.projectBudgetCents, input.projectSpentCents, budgetDeltaCents, applied),
  };
}

/** "Up $120" or "Down $45", for a change in cents. Empty for no change. */
export function deltaWords(deltaCents: number, format: (cents: number) => string): string {
  if (!deltaCents) return "No change";
  return `${deltaCents > 0 ? "Up" : "Down"} ${format(Math.abs(deltaCents))}`;
}

/** An item counts as ordered once a purchase order naming it has been sent. Alerts stop from then on. */
export function isOrdered(lines: { kind: "availability" | "order"; status: "draft" | "sent" | "replied" | "closed" }[]): boolean {
  return lines.some((l) => l.kind === "order" && l.status !== "draft");
}

/** A project gets alerts until it is complete. */
export const isActiveStage = (stage: string) => stage !== "complete";
