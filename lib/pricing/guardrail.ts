// Margin guardrails: the check made whenever a designer commits prices to a client. Pure functions and integer
// cents. Margin is always before GST, as a share of the client's price, to match the project's target margin.
// Nothing here is ever shown to a client.

export type MarginLine = {
  id: string;
  label: string;
  quantity: number;
  /** What the client pays for the whole line, before GST. */
  sellExGstCents: number;
  /** What the studio pays for the whole line, before GST. Null when there is no trade cost on file. */
  costExGstCents: number | null;
};

export type MarginThresholds = {
  /** The project's own target margin, in basis points (2500 = 25%). */
  targetBps: number;
  /** The studio's "warn below". Null means warn below the project's target. */
  warnBelowBps: number | null;
  /** The studio's "block below". Null means nothing is ever blocked. */
  blockBelowBps: number | null;
};

export type MarginLevel = "ok" | "warn" | "block";
export type MarginHealth = "above_target" | "below_target" | "below_minimum" | "unknown";
export const marginHealthLabels: Record<MarginHealth, string> = { above_target: "Above Target", below_target: "Below Target", below_minimum: "Below Minimum", unknown: "No Margin Yet" };

export type AssessedLine = MarginLine & { marginExGstCents: number | null; marginBps: number | null; costUnknown: boolean };

export type MarginAssessment = {
  /** The margin on every line with a known cost. Null when no such line has a price. */
  marginBps: number | null;
  sellExGstCents: number;
  costExGstCents: number;
  marginExGstCents: number;
  pricedCount: number;
  /** Lines left out of the figure because there is no trade cost on file. */
  unknownCount: number;
  level: MarginLevel;
  health: MarginHealth;
  targetBps: number;
  /** The figure the warning uses: the studio's, or the project's target when the studio has not set one. */
  warnBelowBps: number;
  blockBelowBps: number | null;
  /** Lowest margin first. Lines with no cost on file come last, flagged. */
  lines: AssessedLine[];
};

export const bpsOf = (marginCents: number, sellCents: number): number | null => (sellCents > 0 ? Math.round((marginCents * 10_000) / sellCents) : null);

export function assessMargin(lines: MarginLine[], thresholds: MarginThresholds): MarginAssessment {
  const assessed: AssessedLine[] = lines.map((line) => {
    if (line.costExGstCents == null) return { ...line, marginExGstCents: null, marginBps: null, costUnknown: true };
    const margin = line.sellExGstCents - line.costExGstCents;
    return { ...line, marginExGstCents: margin, marginBps: bpsOf(margin, line.sellExGstCents), costUnknown: false };
  });
  const known = assessed.filter((l) => !l.costUnknown);
  const sell = known.reduce((sum, l) => sum + l.sellExGstCents, 0);
  const cost = known.reduce((sum, l) => sum + (l.costExGstCents ?? 0), 0);
  const marginBps = bpsOf(sell - cost, sell);
  const warnBelowBps = thresholds.warnBelowBps ?? thresholds.targetBps;
  const blockBelowBps = thresholds.blockBelowBps;

  const level: MarginLevel = marginBps == null ? "ok" : blockBelowBps != null && marginBps < blockBelowBps ? "block" : marginBps < warnBelowBps ? "warn" : "ok";
  // The minimum is the studio's block figure, or its own warn figure when it has set one and not a block.
  const minimumBps = blockBelowBps ?? thresholds.warnBelowBps;
  const health: MarginHealth = marginBps == null ? "unknown" : minimumBps != null && marginBps < minimumBps ? "below_minimum" : marginBps < thresholds.targetBps ? "below_target" : "above_target";

  // A line with no price to the client has no margin to rank, so it sits with the lowest.
  const rank = (l: AssessedLine) => l.marginBps ?? -1_000_000;
  const sorted = [...known.sort((a, b) => rank(a) - rank(b) || (a.marginExGstCents ?? 0) - (b.marginExGstCents ?? 0) || a.label.localeCompare(b.label)), ...assessed.filter((l) => l.costUnknown).sort((a, b) => b.sellExGstCents - a.sellExGstCents || a.label.localeCompare(b.label))];

  return { marginBps, sellExGstCents: sell, costExGstCents: cost, marginExGstCents: sell - cost, pricedCount: known.length, unknownCount: assessed.length - known.length, level, health, targetBps: thresholds.targetBps, warnBelowBps, blockBelowBps, lines: sorted };
}

/** Whether this person may go on. A warning can be continued by anyone who gives a reason. A block needs a studio admin. */
export const canContinuePast = (level: MarginLevel, isStudioAdmin: boolean) => level === "ok" || level === "warn" || isStudioAdmin;

/** The moments a designer commits prices to a client. */
export const marginActions = {
  publish_presentation: "publishing this presentation",
  share_presentation: "sharing this presentation",
  send_for_signature: "sending these selections for signature",
  raise_variation: "raising this variation",
  create_invoice: "creating this invoice",
  price_override: "setting this client price",
  project_pricing: "changing how client prices are set",
  rebalance_apply: "applying these swaps",
} as const;
export type MarginAction = keyof typeof marginActions;

/** What the dialog shows. Built on the server, and only ever for people who may see costs. */
export type MarginWarning = {
  action: MarginAction;
  level: "warn" | "block";
  canContinue: boolean;
  /** False for someone who may not see costs: they are told to ask, with no figures. */
  showFigures: boolean;
  marginBps: number | null;
  targetBps: number;
  warnBelowBps: number;
  blockBelowBps: number | null;
  pricedCount: number;
  unknownCount: number;
  lines: { id: string; label: string; quantity: number; sellExGstCents: number; marginBps: number | null; costUnknown: boolean }[];
  reviewHref: string;
};

/** "25%" for 2500, "12.5%" for 1250. */
export const marginPercent = (bps: number | null) => (bps == null ? "Not Yet" : `${Number((bps / 100).toFixed(1))}%`);

/** The studio's guardrails as stored, with anything out of range ignored. A block above the warn figure is pulled down to it. */
export function marginSettingsFrom(row: { warnBelowBps: number | null; blockBelowBps: number | null } | null | undefined): { warnBelowBps: number | null; blockBelowBps: number | null; saved: boolean } {
  const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isInteger(v) && v > 0 && v < 10_000;
  if (!row) return { warnBelowBps: null, blockBelowBps: null, saved: false };
  const warnBelowBps = ok(row.warnBelowBps) ? row.warnBelowBps : null;
  const block = ok(row.blockBelowBps) ? row.blockBelowBps : null;
  return { warnBelowBps, blockBelowBps: block != null && warnBelowBps != null && block > warnBelowBps ? warnBelowBps : block, saved: true };
}

/** The margin a new project aims for, used where there is no project and the studio has set no figure of its own. */
export const DEFAULT_MARGIN_TARGET_BPS = 2500;

/**
 * The margin a catalogue card is judged against: the studio's "warn below" figure when it has set one, otherwise
 * 25%. A card's margin stands out only when it falls below this.
 */
export function catalogueMarginTargetBps(settings: { warnBelowBps: number | null } | null | undefined): number {
  const warn = settings?.warnBelowBps;
  return typeof warn === "number" && Number.isInteger(warn) && warn > 0 && warn < 10_000 ? warn : DEFAULT_MARGIN_TARGET_BPS;
}
