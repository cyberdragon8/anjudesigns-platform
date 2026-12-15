import "server-only";
import { appendFileSync } from "node:fs";

// Text messages through MessageMedia. Texts are an extra to email: if they are not set up or fail,
// the email has still been sent, so a problem here is logged and never stops the action.

// Australian mobiles in the forms people type them, to the international form the provider needs.
export function normaliseMobile(input: string | null | undefined): string | null {
  const digits = (input ?? "").replace(/[^\d+]/g, "");
  if (/^\+614\d{8}$/.test(digits)) return digits;
  if (/^614\d{8}$/.test(digits)) return `+${digits}`;
  if (/^04\d{8}$/.test(digits)) return `+61${digits.slice(1)}`;
  return null;
}

export function smsConfigured() {
  return Boolean(process.env.MESSAGEMEDIA_API_KEY && process.env.MESSAGEMEDIA_API_SECRET);
}

export async function sendSms(to: string | null | undefined, content: string): Promise<boolean> {
  const number = normaliseMobile(to);
  if (!number) return false;
  const text = content.slice(0, 459);

  const capture = process.env.SMS_CAPTURE_FILE;
  if (capture && process.env.NODE_ENV !== "production") {
    appendFileSync(capture, `${JSON.stringify({ to: number, text })}\n`);
    return true;
  }
  if (!smsConfigured()) {
    if (process.env.NODE_ENV !== "production") console.log(`\n[text not sent, MessageMedia is not set up]\nTo: ${number}\n${text}\n`);
    return false;
  }
  try {
    const auth = Buffer.from(`${process.env.MESSAGEMEDIA_API_KEY}:${process.env.MESSAGEMEDIA_API_SECRET}`).toString("base64");
    const response = await fetch("https://api.messagemedia.com/v1/messages", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ messages: [{ content: text, destination_number: number, format: "SMS", ...(process.env.MESSAGEMEDIA_SENDER ? { source_number: process.env.MESSAGEMEDIA_SENDER, source_number_type: "ALPHANUMERIC" } : {}) }] }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) console.error("Text message was not accepted", response.status);
    return response.ok;
  } catch (error) {
    console.error("Text message failed", error);
    return false;
  }
}
