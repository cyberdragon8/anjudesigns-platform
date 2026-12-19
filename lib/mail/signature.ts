// The sign off added under each email: the person's own signature, else the studio's default, else their name
// and the studio. Pure functions, unit tested.

import { formatAuPhone } from "@/lib/validation/common";

export type SignatureInput = { name: string; title?: string | null; phone?: string | null; extra?: string | null; showLogo?: boolean };

const escape = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The signature as plain text lines and as HTML. The logo only appears in the HTML, when asked for. */
export function renderSignature(sig: SignatureInput, studio: { name: string; logoUrl?: string | null }): { text: string; html: string } {
  const lines = [sig.name.trim(), sig.title?.trim(), studio.name.trim(), formatAuPhone(sig.phone)].filter((l): l is string => Boolean(l));
  const extra = sig.extra?.trim() ?? "";
  const text = [lines.join("\n"), extra].filter(Boolean).join("\n\n");
  const logo = sig.showLogo && studio.logoUrl ? `<img src="${escape(studio.logoUrl)}" alt="${escape(studio.name)}" height="32" style="display:block;height:32px;width:auto;margin:0 0 10px;border:0">` : "";
  const [first, ...rest] = lines;
  const html = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.55;color:#5f5a52"><tr><td class="sa-muted">${logo}<strong class="sa-ink" style="color:#1a1714;font-size:14px">${escape(first ?? "")}</strong>${rest.map((l) => `<br>${escape(l)}`).join("")}${extra ? `<p style="margin:10px 0 0;white-space:pre-line">${escape(extra)}</p>` : ""}</td></tr></table>`;
  return { text, html };
}

/** The signature to use: the person's own, then the studio's default with their name, then their name alone. */
export function chooseSignature<T extends SignatureInput & { userId: string | null }>(signatures: T[], user: { id: string; name: string }): SignatureInput & { id?: string } {
  const own = signatures.find((s) => s.userId === user.id);
  if (own) return own;
  const studio = signatures.find((s) => s.userId === null);
  if (studio) return { ...studio, name: user.name };
  return { name: user.name, showLogo: true };
}
