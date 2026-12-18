import "server-only";
import { escapeHtml, layout, note, para, sendEmail, button } from "./index";

// The monthly summary email: last month's headline figures for a studio admin, with how each moved against the
// month before, and a link to Reports. Sent on the first of each month by /api/cron/monthly-summary.

export type SummaryLine = { label: string; value: string; change: string | null; detail?: string };

export type MonthlySummary = {
  studioName: string;
  monthLabel: string;
  previousLabel: string;
  lines: SummaryLine[];
  reportsUrl: string;
  unsubscribeUrl: string;
};

const ink = "#141311";
const muted = "#6f6a62";
const rule = "#eee9e0";

function figuresTable(lines: SummaryLine[]) {
  const rows = lines
    .map(
      (l) => `<tr>
<td style="padding:12px 0;border-bottom:1px solid ${rule};font-size:14px;color:${muted};vertical-align:top">${escapeHtml(l.label)}${l.detail ? `<br><span style="font-size:12px">${escapeHtml(l.detail)}</span>` : ""}</td>
<td align="right" style="padding:12px 0 12px 12px;border-bottom:1px solid ${rule};vertical-align:top;white-space:nowrap"><span style="font-family:Georgia,'Times New Roman',serif;font-size:20px;color:${ink}">${escapeHtml(l.value)}</span>${l.change ? `<br><span style="font-size:12px;color:${muted}">${escapeHtml(l.change)}</span>` : ""}</td>
</tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 0;border-top:1px solid ${rule}">${rows}</table>`;
}

export function monthlySummaryEmail(to: { name: string }, summary: MonthlySummary) {
  const first = to.name.split(" ")[0] || "there";
  const lead = `Here is how ${summary.studioName} went in ${summary.monthLabel}, compared with ${summary.previousLabel}.`;
  const subject = `Your Studio in ${summary.monthLabel}`;
  const text = [
    `Hi ${first},`,
    "",
    lead,
    "",
    ...summary.lines.map((l) => `${l.label}: ${l.value}${l.change ? ` (${l.change})` : ""}${l.detail ? `. ${l.detail}` : ""}`),
    "",
    `See the full reports: ${summary.reportsUrl}`,
    "",
    `You get this on the first of each month because you are a studio admin. To stop it, open this link: ${summary.unsubscribeUrl}`,
  ].join("\n");
  const html = layout(
    `Your Studio in ${summary.monthLabel}`,
    `${para(`Hi ${escapeHtml(first)},`)}${para(escapeHtml(lead), true)}${figuresTable(summary.lines)}${button(summary.reportsUrl, "Open Reports")}${note(
      `Money is before GST, by invoice and bill date, the same as the Finance page. You get this on the first of each month because you are a studio admin. <a href="${escapeHtml(summary.unsubscribeUrl)}" style="color:${muted}">Stop these emails</a>.`,
    )}`,
    { eyebrow: summary.studioName, preheader: lead, reason: "You are receiving this monthly summary because you are a studio admin in Studio Anju." },
  );
  return { subject, text, html };
}

export async function sendMonthlySummary(to: { name: string; email: string }, summary: MonthlySummary) {
  const email = monthlySummaryEmail(to, summary);
  await sendEmail({ to: to.email, subject: email.subject, text: email.text, html: email.html });
}
