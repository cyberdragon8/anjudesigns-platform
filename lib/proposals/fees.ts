import { formatMoney, formatPercent, splitGst, MAX_CENTS } from "@/lib/pricing/money";
import type { FeeRules, ProposalType } from "./types";

// Design fee arithmetic. Money is whole cents throughout, and GST is 10% for a registered studio.

export type FeeBreakdown = { exGstCents: number; gstCents: number; incGstCents: number; depositCents: number; balanceCents: number };

// The fee before and after GST, with the deposit due on signing and the balance due later.
export function feeBreakdown(exGstCents: number, gstRegistered: boolean, depositBps: number): FeeBreakdown {
  const ex = Math.max(0, Math.round(exGstCents));
  const { gst, incGst } = gstRegistered ? splitGst(ex, false) : { gst: 0, incGst: ex };
  const bps = Math.min(10_000, Math.max(0, Math.round(depositBps)));
  const depositCents = Math.round((incGst * bps) / 10_000);
  return { exGstCents: ex, gstCents: gst, incGstCents: incGst, depositCents, balanceCents: incGst - depositCents };
}

// The fee line at the top of the Design Fee section.
export function feeHeadline(exGstCents: number, gstRegistered: boolean): string {
  const { incGstCents } = feeBreakdown(exGstCents, gstRegistered, 0);
  return gstRegistered ? `${formatMoney(exGstCents)} + GST (${formatMoney(incGstCents)} inclusive of GST)` : `${formatMoney(exGstCents)} (GST does not apply)`;
}

export function roundToStep(cents: number, step: number): number {
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  const s = Math.max(1, Math.round(step));
  return Math.round(cents / s) * s;
}

export type FeeSuggestion = { cents: number; basis: string };

// A starting fee from the studio's fee rules. The designer can always change it.
// Per room: each room at the rate for this type of proposal. Percent of budget: a share of the client's budget,
// falling back to per room when there is no budget. Never below the minimum.
export function suggestFee(input: { rules: FeeRules; type: ProposalType; roomCount: number; budgetCents: number | null }): FeeSuggestion {
  const { rules, type } = input;
  const rooms = Math.max(0, Math.floor(input.roomCount));
  const rate = Math.max(0, rules.perRoomCents[type] ?? 0);
  let cents = 0;
  let basis = "";
  if (rules.method === "fixed" && rules.fixedCents > 0) {
    return { cents: Math.min(rules.fixedCents, MAX_CENTS), basis: "Based on your set fee, before GST." };
  }
  if (rules.method === "percent_of_budget" && input.budgetCents && input.budgetCents > 0) {
    cents = Math.round((input.budgetCents * rules.percentBps) / 10_000);
    basis = `${formatPercent(rules.percentBps)} of the ${formatMoney(input.budgetCents)} budget`;
  } else if (rooms > 0 && rate > 0) {
    cents = rooms * rate;
    basis = `${rooms} ${rooms === 1 ? "room" : "rooms"} at ${formatMoney(rate)} a room`;
  }
  cents = roundToStep(cents, rules.roundToCents);
  if (cents < rules.minimumCents) {
    cents = rules.minimumCents;
    basis = basis ? `the minimum fee, as ${basis} comes to less` : "the minimum fee";
  }
  return { cents: Math.min(cents, MAX_CENTS), basis: `Based on ${basis}, before GST.` };
}

const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];

// "two (2)", the way agreements write small numbers. Larger numbers are written as digits.
export function numberWords(n: number): string {
  const value = Math.max(0, Math.round(n));
  return value <= 20 ? `${words[value]} (${value})` : String(value);
}

// "Living Room, Dining Room and Main Bedroom".
export function listText(items: string[]): string {
  const clean = items.map((i) => i.trim()).filter(Boolean);
  if (clean.length <= 1) return clean[0] ?? "";
  return `${clean.slice(0, -1).join(", ")} and ${clean.at(-1)}`;
}
