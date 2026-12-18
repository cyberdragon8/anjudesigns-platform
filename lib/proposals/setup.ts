import type { ProposalSettings } from "./types";

// How far a studio is through Proposal Settings. Proposals cannot be sent until Your Studio is done.

export const settingsSections = [
  { key: "studio", label: "Your Studio", text: "Your name, address and who signs" },
  { key: "fees", label: "Fees", text: "How the design fee is suggested and paid" },
  { key: "payment", label: "Payment and Delivery", text: "Invoices, interest, orders and delivery" },
  { key: "types", label: "Proposal Types", text: "What each kind of proposal includes" },
  { key: "sending", label: "Sending", text: "Signing links, email and reminders" },
  { key: "terms", label: "Terms and Conditions", text: "The standard terms and your choices" },
] as const;
export type SettingsSection = (typeof settingsSections)[number]["key"];
export const isSettingsSection = (v: unknown): v is SettingsSection => settingsSections.some((s) => s.key === v);

export type SetupStep = { key: SettingsSection; label: string; done: boolean; missing: string };

export function setupSteps(s: ProposalSettings): SetupStep[] {
  const studioMissing = [!s.studio.legalName.trim() && "business name", !s.studio.address.trim() && "address", !s.studio.signatories.length && "who signs"].filter(Boolean).join(", ");
  return [
    { key: "studio", label: "Studio Details", done: !studioMissing, missing: studioMissing ? `Add your ${studioMissing}` : "" },
    { key: "fees", label: "Fees", done: s.setup.fees, missing: "Check how fees are suggested" },
    { key: "payment", label: "Payment Terms", done: s.setup.payment, missing: "Check the payment and delivery terms" },
    { key: "types", label: "Proposal Types", done: s.setup.types, missing: "Check what each proposal includes" },
    { key: "terms", label: "Terms Reviewed", done: s.setup.terms, missing: "Read the terms and make your choices" },
  ];
}
