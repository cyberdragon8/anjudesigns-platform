// The facts the Privacy Policy and Terms of Use quote about the business that operates the platform.
// Anything still marked TO_BE_CONFIRMED is left off the public pages until it is filled in. Never guess a value here.

import { SIGN_IN_RETENTION_MONTHS } from "@/lib/team/rules";

export const TO_BE_CONFIRMED = "TO BE CONFIRMED";

export const legalEntity = {
  /** The name people know the platform by. */
  tradingName: "Studio Anju",
  /** The registered legal name of the company or person that operates the platform. */
  legalName: "Studio Reiken Pty Ltd",
  /** Australian Business Number of that entity. */
  abn: "88 687 121 179",
  /** Registered or principal business address, for notices. */
  registeredAddress: TO_BE_CONFIRMED,
  /** Where the platform is operated from. */
  location: "Brisbane, Queensland, Australia",
  website: "https://studioanju.com.au",
  /** Where privacy requests and complaints are sent. */
  privacyEmail: "hello@studioanju.com.au",
  /** Where legal notices and general questions about the terms are sent. */
  contactEmail: "hello@studioanju.com.au",
} as const;

/** Shown at the top of both pages. Change it whenever the wording changes. */
export const LEGAL_LAST_UPDATED = "19 December 2026";

// Commercial settings the documents quote. They are promises, so change them only with the business's agreement.
export const legalTerms = {
  /** Notice given before a change to the terms or the privacy policy that matters takes effect. */
  changeNoticeDays: 30,
  /** Notice we give before ending a studio's access without cause. */
  terminationNoticeDays: 30,
  /** How long an overdue amount may stay unpaid after a reminder before access may be suspended. */
  overdueGraceDays: 14,
  /** How long a studio may ask for an export of its data after its access ends. */
  exportWindowDays: 30,
  /** How long after the export window studio data is deleted or de-identified. */
  deletionDays: 90,
  /** How long we aim to take to answer a privacy request or complaint. */
  privacyResponseDays: 30,
  /** How long sign-in records are kept. The same figure the daily clean-up uses, so the policy cannot drift from it. */
  signInRecordMonths: SIGN_IN_RETENTION_MONTHS,
} as const;

export const isConfirmed = (value: string) => value !== TO_BE_CONFIRMED;

/** Lower case, hyphenated id for a section heading, used by the contents list and its anchors. */
export function sectionId(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
