import "server-only";
import { randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";
import { Resend } from "resend";

type Email = {
  to: string | string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  fromName?: string;
  /** A whole from address on the studio's own verified domain, such as "Dana at Harbour <projects@harbour.com.au>". */
  from?: string;
  headers?: Record<string, string>;
  attachments?: { filename: string; content: Buffer }[];
  /**
   * The project this email is about. A read only copy is kept on the project's mail timeline, so everything sent
   * about a project is in one place. Recording it never stops or undoes the email.
   */
  project?: { studioId: string; projectId: string };
};

const from = process.env.EMAIL_FROM ?? "Studio Anju <no-reply@studioanju.com.au>";

/** Sends one email and returns the mail provider's id for it, used to match delivery updates. */
export async function sendEmail(email: Email): Promise<{ id: string | null }> {
  const id = await deliver(email);
  if (email.project) {
    // Loaded on demand: project mail itself sends through this file.
    await import("@/lib/mail/platform-log")
      .then(({ logPlatformEmail }) => logPlatformEmail({ ...email.project!, to: Array.isArray(email.to) ? email.to : [email.to], subject: email.subject, text: email.text, providerId: id }))
      .catch((error: Error) => console.error("Recording a project email failed", error.message));
  }
  return { id };
}

async function deliver(email: Email): Promise<string | null> {
  const to = Array.isArray(email.to) ? email.to : [email.to];
  // End to end tests capture outgoing mail to a file instead of sending it. Never active in production.
  const capture = process.env.EMAIL_CAPTURE_FILE;
  if (capture && process.env.NODE_ENV !== "production") {
    const id = `capture-${randomUUID()}`;
    appendFileSync(
      capture,
      `${JSON.stringify({ id, to: to.join(", "), cc: email.cc ?? [], bcc: email.bcc ?? [], from: email.from ?? null, subject: email.subject, text: email.text, replyTo: email.replyTo ?? null, attachments: (email.attachments ?? []).map((a) => a.filename) })}\n`,
    );
    return id;
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    // Local development without a mail key: print the message so sign-in codes are usable.
    console.log(`\n[email not sent, no RESEND_API_KEY]\nTo: ${to.join(", ")}\nSubject: ${email.subject}\n${email.text}\n`);
    return null;
  }
  // A supplier sees the studio's name, sent from the platform's verified address, unless the studio has its own.
  const address = from.match(/<([^>]+)>/)?.[1] ?? from;
  const { data, error } = await new Resend(key).emails.send({
    from: email.from ?? (email.fromName ? `${email.fromName.replace(/[<>"]/g, "")} <${address}>` : from),
    to,
    cc: email.cc?.length ? email.cc : undefined,
    bcc: email.bcc?.length ? email.bcc : undefined,
    subject: email.subject,
    html: email.html,
    text: email.text,
    replyTo: email.replyTo,
    headers: email.headers,
    attachments: email.attachments?.map((a) => ({ filename: a.filename, content: a.content })),
  });
  if (error) throw new Error(`Email failed: ${error.message}`);
  return data?.id ?? null;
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

/** A one time code as one unbroken string, so a double click or a long press selects all of it to copy. */
export function codeBlock(code: string, expires = "Expires in 10 minutes") {
  const c = escapeHtml(code);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 8px"><tr><td align="center" style="background:${paper};border:1px solid #e6e1d8;border-radius:18px;padding:26px 16px 22px">
<p style="margin:0;font-family:${sans};font-size:11px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:${muted}">Your Code</p>
<p style="margin:10px 0 0;padding-left:14px;font-family:${sans};font-size:44px;line-height:1.1;font-weight:600;letter-spacing:14px;color:${ink};-webkit-user-select:all;user-select:all">${c}</p>
<p style="margin:14px 0 0"><span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#ffffff;border:1px solid #e6e1d8;font-family:${sans};font-size:12px;color:${muted}">${escapeHtml(expires)}</span></p>
<p style="margin:12px 0 0;font-family:${sans};font-size:12px;color:${muted}">Double click or press and hold the code to copy it.</p>
</td></tr></table>`;
}

export function layout(title: string, body: string, opts: { eyebrow?: string; preheader?: string; reason?: string } = {}) {
  const preheader = opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(opts.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>` : "";
  const eyebrow = opts.eyebrow ? `<p style="margin:0 0 14px;font-family:${sans};font-size:11px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:${brand}">${escapeHtml(opts.eyebrow)}</p>` : "";
  const year = new Date().getFullYear();
  const reason = opts.reason ?? "You are receiving this because you have an account with Studio Anju or a studio that uses it.";
  return `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(title)}</title>
<style>@media (max-width:600px){.pad{padding-left:24px!important;padding-right:24px!important}.title{font-size:26px!important}.foot td{display:block!important;width:100%!important;text-align:left!important}.foot .links{padding-top:14px!important}}</style></head>
<body style="margin:0;padding:0;background:${paper};font-family:${sans};color:${ink};-webkit-font-smoothing:antialiased">${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${paper}"><tr><td align="center" style="padding:36px 14px 44px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px">
<tr><td class="pad" style="background:${ink};border-radius:22px 22px 0 0;padding:30px 40px 26px">
<img src="${assetOrigin}/brand/studio-anju-logo-white.png" width="145" height="36" alt="Studio Anju" style="display:block;border:0;height:36px;width:auto">
</td></tr>
<tr><td style="background:${brand};height:3px;line-height:3px;font-size:0">&nbsp;</td></tr>
<tr><td class="pad" style="background:#ffffff;padding:40px 40px 40px;font-size:15px;line-height:1.65;color:#3a3732">
${eyebrow}<h1 class="title" style="margin:0 0 18px;font-family:${serif};font-size:30px;line-height:1.2;font-weight:400;color:${ink}">${escapeHtml(title)}</h1>
${body}
</td></tr>
<tr><td class="pad" style="background:#faf8f4;border-top:1px solid #eee9e0;border-radius:0 0 22px 22px;padding:22px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="foot"><tr>
<td style="vertical-align:middle">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;padding-right:12px"><img src="${assetOrigin}/brand/studio-anju-icon.png" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px"></td>
<td style="vertical-align:middle;font-size:12px;line-height:1.5;color:${muted}"><span style="font-family:${serif};font-size:16px;color:${ink}">Studio Anju</span><br>Interior design, Brisbane</td>
</tr></table>
</td>
<td class="links" align="right" style="vertical-align:middle;font-size:12px;line-height:1.8">
<a href="${assetOrigin}/help" style="color:${ink};text-decoration:none;font-weight:600">Help Centre</a><span style="color:#c9c2b6">&nbsp;&nbsp;/&nbsp;&nbsp;</span><a href="https://studioanju.com.au" style="color:${ink};text-decoration:none;font-weight:600">studioanju.com.au</a>
</td>
</tr></table>
</td></tr>
<tr><td style="padding:20px 28px 0;text-align:center;font-size:11px;line-height:1.7;color:#9a948a">${escapeHtml(reason)}<br>&copy; ${year} Studio Anju. Brisbane, Australia.</td></tr>
</table></td></tr></table></body></html>`;
}
