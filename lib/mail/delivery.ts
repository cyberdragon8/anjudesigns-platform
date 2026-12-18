import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { contacts, mailAddressFlags, mailMessages } from "@/lib/db/schema";
import { recordLogDelivery } from "@/lib/email/log";
import type { LogStatus } from "@/lib/email/rules";
import { parseMailboxList } from "./address";
import { nextDeliveryStatus, type DeliveryStatus } from "./labels";

// Delivery updates from the mail provider for every email the platform sent, matched on the provider's id. A bounce or spam complaint also flags the
// address, so it shows on the contact and in the To box next time.

const statusFor: Record<string, DeliveryStatus> = {
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.failed": "failed",
  "email.suppressed": "failed",
};

export const deliveryEvents = Object.keys(statusFor);

export async function recordDelivery(type: string, data: Record<string, unknown>): Promise<{ stored: true } | { ignored: true }> {
  const status = statusFor[type];
  const providerId = typeof data.email_id === "string" ? data.email_id : null;
  if (!status || !providerId) return { ignored: true };
  const reason = (data.bounce as { message?: string } | undefined)?.message ?? (data.failed as { reason?: string } | undefined)?.reason ?? (data.suppressed as { message?: string } | undefined)?.message ?? null;
  const detail = reason ? String(reason).slice(0, 300) : null;

  // Every email the platform sends is in the Email Log, whatever it was: project mail, a sign in code, a reminder.
  const logged = await recordLogDelivery(providerId, status as LogStatus, detail);
  // Project mail also shows its delivery on the message itself.
  const [message] = await db.select().from(mailMessages).where(eq(mailMessages.providerId, providerId)).limit(1);
  if (!logged && !message) return { ignored: true };

  if (message) {
    const next = nextDeliveryStatus(message.deliveryStatus, status);
    await db
      .update(mailMessages)
      .set({ deliveryStatus: next, deliveryDetail: next === status && detail ? detail : message.deliveryDetail, updatedAt: new Date() })
      .where(eq(mailMessages.id, message.id));
  }

  const studioId = message?.studioId ?? logged?.studioId ?? null;
  if (studioId && (status === "bounced" || status === "complained")) {
    // The address is flagged for the studio. Optional messages stop going to it, and it shows on the contact.
    const addresses = parseMailboxList(Array.isArray(data.to) ? (data.to as string[]) : (message?.toAddresses ?? logged?.to ?? [])).map((b) => b.email);
    const note = status === "bounced" ? (detail ?? "Mail to this address bounced.") : "This person marked an email as spam.";
    for (const email of addresses) {
      await db
        .insert(mailAddressFlags)
        .values({ studioId, email, status, detail: note })
        .onConflictDoUpdate({ target: [mailAddressFlags.studioId, mailAddressFlags.email], set: { status, detail: note, at: new Date() } });
      await db
        .update(contacts)
        .set({ bouncedAt: new Date(), bounceReason: note, updatedAt: new Date() })
        .where(and(eq(contacts.studioId, studioId), sql`lower(${contacts.email}) = ${email}`));
    }
  }
  return { stored: true };
}

/** Clears a flag once the studio has fixed or confirmed an address. */
export async function clearAddressFlag(studioId: string, email: string) {
  await db.delete(mailAddressFlags).where(and(eq(mailAddressFlags.studioId, studioId), eq(mailAddressFlags.email, email.toLowerCase())));
  await db.update(contacts).set({ bouncedAt: null, bounceReason: null }).where(and(eq(contacts.studioId, studioId), sql`lower(${contacts.email}) = ${email.toLowerCase()}`));
}
