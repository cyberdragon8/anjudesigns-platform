import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships } from "@/lib/db/schema";
import { escapeHtml } from "@/lib/email";
import { monthlyEmailOn, readUnsubscribeToken, setMonthlyEmail } from "@/lib/reports/email-preference";

// The link at the foot of the monthly summary email. Opening it shows a button rather than turning the email off
// straight away, because mail scanners open links in messages. Pressing the button turns it off for that person.

function page(title: string, body: string, status = 200) {
  const html = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#f4f2ee;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#141311">
<main style="max-width:30rem;margin:12vh auto;padding:2.25rem;background:#fff;border-radius:1.25rem;box-shadow:0 1px 2px rgb(0 0 0/0.04),0 12px 32px -16px rgb(0 0 0/0.18)">
<p style="margin:0 0 0.75rem;font-size:0.72rem;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:#615c54">Studio Anju</p>
<h1 style="margin:0 0 0.75rem;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:1.9rem;line-height:1.15">${escapeHtml(title)}</h1>
${body}
</main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}

const p = (text: string) => `<p style="margin:0 0 1rem;font-size:1rem;line-height:1.6;color:#3a3732">${text}</p>`;
const link = `<a href="/reports" style="color:#141311">Reports</a>`;

async function readTarget(token: string | null) {
  const target = readUnsubscribeToken(token);
  if (!target) return null;
  // Only someone still in the studio has a choice to change.
  const [member] = await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.studioId, target.studioId), eq(memberships.userId, target.userId))).limit(1);
  return member ? target : null;
}

const invalid = () => page("This Link Does Not Work", p("It may have been copied only in part. You can turn the monthly summary off or on from the Reports page after signing in."), 400);

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const target = await readTarget(token);
  if (!target) return invalid();
  if (!(await monthlyEmailOn(target.studioId, target.userId))) return page("Monthly Summary Is Off", p(`You will not get the monthly summary email. You can turn it back on from ${link}.`));
  return page(
    "Stop the Monthly Summary?",
    `${p("You will no longer get last month's figures by email on the first of each month. You can turn it back on from the Reports page at any time.")}
<form method="post"><input type="hidden" name="token" value="${escapeHtml(token ?? "")}">
<button type="submit" style="display:inline-flex;align-items:center;min-height:2.75rem;padding:0 1.5rem;border:0;border-radius:999px;background:#141311;color:#fff;font:600 0.9rem 'Helvetica Neue',Helvetica,Arial,sans-serif;cursor:pointer">Stop These Emails</button></form>`,
  );
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const token = form?.get("token");
  const target = await readTarget(typeof token === "string" ? token : null);
  if (!target) return invalid();
  if (await monthlyEmailOn(target.studioId, target.userId)) await setMonthlyEmail(target.studioId, target.userId, false, "email");
  return page("Monthly Summary Turned Off", p(`You will not get the monthly summary email any more. You can turn it back on from ${link}.`));
}
