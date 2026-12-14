import { createHmac, timingSafeEqual } from "node:crypto";

// Xero signs each webhook with the app's webhook key: base64 of HMAC SHA-256 over the exact body it sent.
// Xero also tests this when the webhook is first set up, by sending one good and one bad signature.
export function verifyXeroSignature(body: string, signature: string | null, key: string | undefined): boolean {
  if (!signature || !key) return false;
  const expected = createHmac("sha256", key).update(body, "utf8").digest();
  let given: Buffer;
  try {
    given = Buffer.from(signature, "base64");
  } catch {
    return false;
  }
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export type XeroEvent = { tenantId: string; category: string; resourceId: string };

export function parseXeroEvents(body: string): XeroEvent[] {
  try {
    const parsed = JSON.parse(body) as { events?: unknown };
    if (!Array.isArray(parsed.events)) return [];
    return parsed.events.flatMap((raw) => {
      const e = raw as Record<string, unknown>;
      return typeof e.tenantId === "string" && typeof e.eventCategory === "string" && typeof e.resourceId === "string" ? [{ tenantId: e.tenantId, category: e.eventCategory, resourceId: e.resourceId }] : [];
    });
  } catch {
    return [];
  }
}
