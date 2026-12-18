import "server-only";
import { appendFileSync } from "node:fs";
import { Resend } from "resend";

type Email = { to: string; subject: string; html: string; text: string; replyTo?: string; fromName?: string; attachments?: { filename: string; content: Buffer }[] };

const from = process.env.EMAIL_FROM ?? "Studio Anju <no-reply@studioanju.com.au>";

export async function sendEmail(email: Email): Promise<void> {
  // End to end tests capture outgoing mail to a file instead of sending it. Never active in production.
  const capture = process.env.EMAIL_CAPTURE_FILE;
  if (capture && process.env.NODE_ENV !== "production") {
    appendFileSync(capture, `${JSON.stringify({ to: email.to, subject: email.subject, text: email.text, replyTo: email.replyTo ?? null, attachments: (email.attachments ?? []).map((a) => a.filename) })}\n`);
    return;
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    // Local development without a mail key: print the message so sign-in codes are usable.
    console.log(`\n[email not sent, no RESEND_API_KEY]\nTo: ${email.to}\nSubject: ${email.subject}\n${email.text}\n`);
    return;
  }
  // A supplier sees the studio's name, sent from the platform's verified address.
  const address = from.match(/<([^>]+)>/)?.[1] ?? from;
  const { error } = await new Resend(key).emails.send({
    from: email.fromName ? `${email.fromName.replace(/[<>"]/g, "")} <${address}>` : from,
    to: email.to,
    subject: email.subject,
    html: email.html,
    text: email.text,
    replyTo: email.replyTo,
    attachments: email.attachments?.map((a) => ({ filename: a.filename, content: a.content })),
  });
  if (error) throw new Error(`Email failed: ${error.message}`);
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// Images in mail must load from a public address. The production domain always serves them.
const assetOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://anjudesigns-platform.vercel.app";

const ink = "#141311";
const paper = "#f4f2ee";
const muted = "#6f6a62";
const brand = "#b0482b";
const serif = "Georgia,'Times New Roman',serif";
const sans = "'Helvetica Neue',Helvetica,Arial,sans-serif";

/** A paragraph of body copy. Pass escaped or trusted HTML. */
export const para = (html: string, last = false) => `<p style="margin:0 0 ${last ? 0 : 16}px">${html}</p>`;

/** Small grey copy for notes and reassurance. */
export const note = (html: string) => `<p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:${muted}">${html}</p>`;

/** The one clear action in a message. */
export function button(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 4px"><tr><td style="border-radius:999px;background:${ink}">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 30px;border-radius:999px;font-family:${sans};font-size:14px;font-weight:600;letter-spacing:0.02em;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a>
</td></tr></table>`;
}

/** Someone else's words, set apart from ours. */
export const quote = (text: string) =>
  `<div style="margin:20px 0 0;padding:16px 20px;border-left:3px solid ${brand};background:${paper};border-radius:0 12px 12px 0;white-space:pre-line;font-size:15px;line-height:1.6;color:${ink}">${escapeHtml(text)}</div>`;

/** A one time code, one box per digit so it is easy to read and copy. */
export function codeBlock(code: string) {
  const cells = code
    .split("")
    .map((d) => `<td style="width:48px;height:60px;border:1px solid #e3dfd7;border-radius:12px;background:${paper};text-align:center;vertical-align:middle;font-family:${sans};font-size:28px;font-weight:500;color:${ink}">${escapeHtml(d)}</td><td style="width:8px"></td>`)
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 8px"><tr>${cells}</tr></table>`;
}

export function layout(title: string, body: string, opts: { eyebrow?: string; preheader?: string } = {}) {
  const preheader = opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(opts.preheader)}</div>` : "";
  const eyebrow = opts.eyebrow ? `<p style="margin:0 0 12px;font-family:${sans};font-size:11px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:${brand}">${escapeHtml(opts.eyebrow)}</p>` : "";
  return `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${paper};font-family:${sans};color:${ink};-webkit-font-smoothing:antialiased">${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${paper}"><tr><td align="center" style="padding:40px 16px 48px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px">
<tr><td style="background:${ink};border-radius:20px 20px 0 0;padding:28px 40px">
<img src="${assetOrigin}/brand/studio-anju-logo-white.png" width="133" height="33" alt="Studio Anju" style="display:block;border:0;height:33px;width:auto">
</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 20px 20px;padding:40px 40px 44px;font-size:15px;line-height:1.65;color:#3a3732">
${eyebrow}<h1 style="margin:0 0 20px;font-family:${serif};font-size:30px;line-height:1.2;font-weight:400;color:${ink}">${escapeHtml(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:28px 40px 0;text-align:center;font-size:12px;line-height:1.7;color:${muted}">
<span style="font-family:${serif};font-size:15px;color:${ink}">Studio Anju</span><br>Interior design, Brisbane<br><a href="https://studioanju.com.au" style="color:${muted};text-decoration:underline">studioanju.com.au</a>
</td></tr>
</table></td></tr></table></body></html>`;
}
