import type { SettingsSection, SetupStep } from "./setup";

// The tabs of Settings, Proposals, in order, and the guided first run that walks through them. Pure, unit tested.
// The tab keys are the ?section= values the page has always used, so older links still open the right tab.

export const proposalTabs: { key: SettingsSection; label: string; step: string }[] = [
  { key: "studio", label: "Studio", step: "Your Studio" },
  { key: "fees", label: "Fees", step: "Your Fees" },
  { key: "payment", label: "Payments", step: "Payments and Delivery" },
  { key: "types", label: "Proposal Types", step: "What Each Proposal Includes" },
  { key: "terms", label: "Terms", step: "Your Terms" },
  { key: "sending", label: "Sending", step: "Sending" },
];

// Other names people may have in a link or bookmark.
const aliases: Record<string, SettingsSection> = { payments: "payment", "payment-and-delivery": "payment", "proposal-types": "types", "terms-and-conditions": "terms", "your-studio": "studio" };

/** The tab an address asks for. With none, the first setup step still to do opens, or Studio. */
export function resolveProposalTab(section: string | null | undefined, steps: SetupStep[]): SettingsSection {
  const key = (section ?? "").trim().toLowerCase();
  const known = proposalTabs.find((t) => t.key === key)?.key ?? aliases[key];
  if (known) return known;
  return steps.find((s) => !s.done)?.key ?? "studio";
}

export const proposalTabHref = (key: SettingsSection, guide = false) => `/settings/proposals?section=${key}${guide ? "&guide=1" : ""}`;

/**
 * The guided first run: shown while nothing is set up yet, and kept on with ?guide=1 as the studio walks through
 * the setup steps in order. Null when the page is not in a guided run or the tab is not a setup step.
 */
export function guidedStep(tab: SettingsSection, steps: SetupStep[], guideAsked: boolean): { index: number; total: number; label: string; back: string | null; next: string | null } | null {
  const done = steps.filter((s) => s.done).length;
  const guided = done === 0 || (guideAsked && done < steps.length);
  const index = steps.findIndex((s) => s.key === tab);
  if (!guided || index < 0) return null;
  const label = proposalTabs.find((t) => t.key === tab)?.step ?? steps[index].label;
  return { index: index + 1, total: steps.length, label, back: index > 0 ? proposalTabHref(steps[index - 1].key, true) : null, next: index < steps.length - 1 ? proposalTabHref(steps[index + 1].key, true) : null };
}

/** The one short line saying what stops proposals being sent, when something does. */
export function setupBlocker(steps: SetupStep[]): { text: string; tab: SettingsSection } | null {
  const studio = steps.find((s) => s.key === "studio");
  if (studio && !studio.done) return { text: "Add your studio details to start sending proposals.", tab: "studio" };
  return null;
}
