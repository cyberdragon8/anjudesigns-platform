import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { emailMessages, supplierRequests, users } from "@/lib/db/schema";
import { layout, escapeHtml, sendEmail } from "@/lib/email";
import { stripQuotedReply, tokenFromAddress } from "@/lib/orders/compose";
import { verifyWebhook } from "@/lib/orders/webhook";

// Receives supplier replies from the mail provider and files each one against the request it answers.
// Every request must carry a valid signature. Anything else is refused without reading it.
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const body = await request.text();
  if (!secret || !verifyWebhook({ secret, id: request.headers.get("svix-id"), timestamp: request.headers.get("svix-timestamp"), signature: request.headers.get("svix-signature"), body })) {
    return new Response("Unauthorized", { status: 401 });
  }

  let event: { type?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (event.type !== "email.received" || !event.data) return Response.json({ ignored: true });

  const data = event.data;
  const addresses = [data.to, data.cc].flat().filter((a): a is string => typeof a === "string");
  const token = addresses.map(tokenFromAddress).find(Boolean);
  if (!token) return Response.json({ ignored: true });
  const [found] = await db.select().from(supplierRequests).where(eq(supplierRequests.replyToken, token)).limit(1);
  // An unknown address is acknowledged so the provider does not keep retrying, but nothing is stored.
  if (!found || found.status === "draft") return Response.json({ ignored: true });

  const text = typeof data.text === "string" && data.text.trim() ? stripQuotedReply(data.text) : "This reply had no plain text. Open it in your mail provider to read it.";
  const providerId = typeof data.email_id === "string" ? data.email_id : request.headers.get("svix-id");
  const from = typeof data.from === "string" ? data.from.slice(0, 300) : "Supplier";
  const subject = typeof data.subject === "string" ? data.subject.slice(0, 300) : "Reply";
  const inserted = await db.insert(emailMessages).values({ studioId: found.studioId, requestId: found.id, direction: "in", fromAddress: from, toAddress: addresses[0].slice(0, 300), subject, bodyText: text, providerId }).onConflictDoNothing().returning({ id: emailMessages.id });
  if (!inserted.length) return Response.json({ duplicate: true });

  if (found.status === "sent") await db.update(supplierRequests).set({ status: "replied", updatedAt: new Date() }).where(eq(supplierRequests.id, found.id));
  if (found.createdBy) {
    const [designer] = await db.select({ email: users.email }).from(users).where(eq(users.id, found.createdBy)).limit(1);
    const link = `https://app.${process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "studioanju.com.au"}/projects/${found.projectId}/orders/${found.id}`;
    if (designer) {
      await sendEmail({ to: designer.email, subject: `Supplier Reply: ${found.subject}`, text: `${from} replied:\n\n${text}\n\nOpen the request:\n${link}`, html: layout("A Supplier Has Replied", `<p style="margin:0 0 12px">${escapeHtml(from)} replied to "${escapeHtml(found.subject)}".</p><p style="margin:0 0 20px;padding-left:14px;border-left:2px solid #c4453f;white-space:pre-line">${escapeHtml(text.slice(0, 2000))}</p><p style="margin:0"><a href="${link}">Open the request</a></p>`) }).catch((error) => console.error("Reply notice failed", error));
    }
  }
  return Response.json({ stored: true });
}
