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

export function layout(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f7f3ed;font-family:Helvetica,Arial,sans-serif;color:#1a1714">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fffdf9;border:1px solid #e2dacd">
<tr><td style="padding:32px 36px 8px;font-family:Georgia,serif;font-size:22px">Studio Anju</td></tr>
<tr><td style="padding:8px 36px 0;font-family:Georgia,serif;font-size:26px;line-height:1.25">${escapeHtml(title)}</td></tr>
<tr><td style="padding:16px 36px 36px;font-size:15px;line-height:1.6">${body}</td></tr>
</table></td></tr></table></body></html>`;
}
