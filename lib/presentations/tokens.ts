import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// One time links and the sessions they open. Only hashes are ever stored, so a copy of the database
// cannot be used to open a presentation.

export const SESSION_COOKIE = "anju_present";

export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const looksLikeToken = (value: string) => /^[A-Za-z0-9_-]{43}$/.test(value);

export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type LinkState = "ok" | "used" | "expired" | "revoked";

export function linkState(link: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date }, now = new Date()): LinkState {
  if (link.revokedAt) return "revoked";
  if (link.usedAt) return "used";
  if (link.expiresAt.getTime() <= now.getTime()) return "expired";
  return "ok";
}

export const linkStateText: Record<LinkState, string> = {
  ok: "Ready to use",
  used: "Opened",
  expired: "Expired before it was opened",
  revoked: "Cancelled",
};

// A link stays valid for a set number of days, up to 30.
export function expiryFromDays(days: number, from = new Date()): Date {
  return new Date(from.getTime() + Math.min(30, Math.max(1, Math.round(days))) * 24 * 60 * 60 * 1000);
}
