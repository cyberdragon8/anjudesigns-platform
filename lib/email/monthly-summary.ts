import "server-only";
import { sendEmail } from "./index";
import { monthlySummaryEmail, type MonthlySummary } from "./templates";

// The monthly summary email: last month's headline figures for a studio admin, with how each moved against the
// month before, and a link to Reports. Sent on the first of each month by /api/cron/monthly-summary. The wording
// and layout are in templates.ts.

export { monthlySummaryEmail, type MonthlySummary, type SummaryLine } from "./templates";

/** Sends it, unless the person has turned it off. The result says which, and the Email Log keeps both. */
export async function sendMonthlySummary(studioId: string, to: { name: string; email: string }, summary: MonthlySummary) {
  const email = monthlySummaryEmail(to, summary);
  return sendEmail({ kind: "monthly_summary", studioId, to: to.email, subject: email.subject, text: email.text, html: email.html });
}
