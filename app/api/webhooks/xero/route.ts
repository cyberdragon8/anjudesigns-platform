import { after } from "next/server";
import { handleXeroEvents } from "@/lib/xero/sync";
import { parseXeroEvents, verifyXeroSignature } from "@/lib/xero/webhook";

// Xero calls this when an invoice or bill changes, for example when it is paid. Xero expects an answer
// within five seconds, so the signature is checked, the call is acknowledged, and the changes are read
// back afterwards. A call without a valid signature is refused, which is also how Xero tests the address.
export async function POST(request: Request) {
  const body = await request.text();
  if (!verifyXeroSignature(body, request.headers.get("x-xero-signature"), process.env.XERO_WEBHOOK_KEY)) return new Response(null, { status: 401 });
  const events = parseXeroEvents(body);
  if (events.length) after(() => handleXeroEvents(events.slice(0, 200)));
  return new Response(null, { status: 200 });
}
