import { createHmac, timingSafeEqual } from "node:crypto";

// Checks that an incoming webhook really came from the mail provider. Resend signs webhooks the Svix way:
// HMAC-SHA256 over "id.timestamp.body" with the secret after its "whsec_" prefix, base64 encoded.
export function verifyWebhook(input: { secret: string; id: string | null; timestamp: string | null; signature: string | null; body: string; now?: number }): boolean {
  const { secret, id, timestamp, signature, body } = input;
  if (!secret || !id || !timestamp || !signature) return false;
  const seconds = Number(timestamp);
  // Reject anything more than five minutes old or from the future, so a captured request cannot be replayed later.
  if (!Number.isFinite(seconds) || Math.abs((input.now ?? Date.now()) / 1000 - seconds) > 300) return false;
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  // The header can list several signatures, each as "v1,<base64>".
  return signature.split(" ").some((part) => {
    const [version, value] = part.split(",");
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
