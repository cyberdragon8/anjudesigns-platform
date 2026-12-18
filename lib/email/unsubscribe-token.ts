import { createHmac, timingSafeEqual } from "node:crypto";

// The signed link in every optional message. It names the studio, the address, the channel and the kind, so it
// can only ever change that one person's choice, and it needs no sign in. It works for 90 days from when the
// message was sent, comfortably past the 30 days the Spam Act asks for.

export const UNSUBSCRIBE_VALID_DAYS = 90;

export type UnsubscribeTarget = { studioId: string; channel: "email" | "sms"; address: string; kind: string };
export type ReadToken = { ok: true; target: UnsubscribeTarget; issuedAt: Date } | { ok: false; reason: "invalid" | "expired" };

function secretFromEnv() {
  const value = process.env.BETTER_AUTH_SECRET;
  if (!value) throw new Error("BETTER_AUTH_SECRET is not set");
  return value;
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(`unsubscribe:${payload}`).digest("base64url");

export function unsubscribeToken(target: UnsubscribeTarget, options: { now?: Date; secret?: string } = {}): string {
  const issued = Math.floor((options.now ?? new Date()).getTime() / 1000);
  const payload = Buffer.from(JSON.stringify({ s: target.studioId, c: target.channel === "sms" ? "s" : "e", a: target.address.toLowerCase(), k: target.kind, t: issued })).toString("base64url");
  return `${payload}.${sign(payload, options.secret ?? secretFromEnv())}`;
}

export function readUnsubscribeToken(token: string | null | undefined, options: { now?: Date; secret?: string } = {}): ReadToken {
  if (!token || token.length > 1200) return { ok: false, reason: "invalid" };
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return { ok: false, reason: "invalid" };
  const expected = Buffer.from(sign(payload, options.secret ?? secretFromEnv()));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "invalid" };
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof d.s !== "string" || typeof d.a !== "string" || typeof d.k !== "string" || typeof d.t !== "number" || (d.c !== "e" && d.c !== "s")) return { ok: false, reason: "invalid" };
    const issuedAt = new Date(d.t * 1000);
    const now = options.now ?? new Date();
    if (now.getTime() - issuedAt.getTime() > UNSUBSCRIBE_VALID_DAYS * 86_400_000) return { ok: false, reason: "expired" };
    return { ok: true, target: { studioId: d.s, channel: d.c === "s" ? "sms" : "email", address: d.a, kind: d.k }, issuedAt };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

/** The page a person opens, and the address a mail program posts to for one click unsubscribe. */
export function unsubscribeUrls(origin: string, token: string): { page: string; oneClick: string } {
  return { page: `${origin}/unsubscribe/${token}`, oneClick: `${origin}/api/unsubscribe?token=${encodeURIComponent(token)}` };
}

/** The headers mail programs read to show their own unsubscribe button (RFC 8058). */
export function unsubscribeHeaders(oneClickUrl: string): Record<string, string> {
  return { "List-Unsubscribe": `<${oneClickUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}
