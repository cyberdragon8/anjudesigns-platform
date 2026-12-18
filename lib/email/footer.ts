// The footer every email carries: who sent it, how to reach them, why the person is receiving it and, for an
// optional message, how to stop it. Built in one place and added by sendEmail, so no sender can leave it out. Pure.

export type SenderIdentity = {
  /** The business name. */
  name: string;
  abn?: string | null;
  /** A postal or street address. */
  address?: string | null;
  email?: string | null;
  phone?: string | null;
};

export type Footer = { identity: SenderIdentity; reason: string; unsubscribeUrl?: string | null };

/** Where layout() leaves room for the footer. sendEmail swaps it for the real thing. */
export const FOOTER_SLOT = "<!--message-footer-->";

const esc = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const clean = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim();

/** An ABN as it is usually written: 12 345 678 901. Anything that is not eleven digits is left as typed. */
export function formatAbn(abn: string | null | undefined): string {
  const digits = clean(abn).replace(/\D/g, "");
  return digits.length === 11 ? `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}` : clean(abn);
}

/** The lines that say who sent the message. The name is always there. */
export function identityLines(identity: SenderIdentity): string[] {
  const abn = formatAbn(identity.abn);
  const contact = [clean(identity.email), clean(identity.phone)].filter(Boolean).join(" or ");
  return [`${clean(identity.name)}${abn ? `, ABN ${abn}` : ""}`, clean(identity.address), contact ? `Contact: ${contact}` : ""].filter(Boolean);
}

export function footerText(footer: Footer): string {
  return ["--", `Sent by ${identityLines(footer.identity).join("\n")}`, clean(footer.reason), footer.unsubscribeUrl ? `Unsubscribe from these emails: ${footer.unsubscribeUrl}` : ""].filter(Boolean).join("\n");
}

export function footerHtml(footer: Footer): string {
  const [first, ...rest] = identityLines(footer.identity);
  const lines = [`Sent by <strong style="font-weight:600;color:#6f6a62">${esc(first)}</strong>`, ...rest.map(esc), esc(clean(footer.reason))];
  if (footer.unsubscribeUrl) lines.push(`<a href="${esc(footer.unsubscribeUrl)}" style="color:#6f6a62;text-decoration:underline">Unsubscribe</a> from these emails.`);
  return `<div data-message-footer style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.7;color:#8a847a;text-align:center">${lines.join("<br>")}</div>`;
}

/**
 * Puts the footer into an email. A message built with layout() has a slot for it. Anything else, such as project
 * mail written by a person, gets it underneath, set apart by a rule.
 */
export function applyFooter(message: { html: string; text: string }, footer: Footer): { html: string; text: string } {
  const html = footerHtml(footer);
  const withFooter = message.html.includes(FOOTER_SLOT)
    ? message.html.replace(FOOTER_SLOT, html)
    : `${message.html}<div style="margin:28px 0 0;padding:14px 0 0;border-top:1px solid #e6e1d8">${html}</div>`;
  return { html: withFooter, text: `${message.text.replace(/\s+$/, "")}\n\n${footerText(footer)}` };
}
