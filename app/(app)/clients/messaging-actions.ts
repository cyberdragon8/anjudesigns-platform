"use server";

import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { clientAddresses } from "@/lib/email/contact-view";
import { ALL_KINDS, setPreference } from "@/lib/email/preferences";

const fail = (formError: string) => ({ ok: false as const, formError });

/**
 * Stops, or allows again, every optional email or text to one of a client's addresses. This is how a studio
 * honours a request made in person, by phone or by a reply such as STOP. A choice the person made themselves
 * with an unsubscribe link can only be undone by them, so the studio cannot turn those back on here.
 */
export async function setClientOptionalMessages(clientId: string, channel: "email" | "sms", address: string, allow: boolean) {
  const ctx = await requirePermission("projects.manage");
  if (!z.uuid().safeParse(clientId).success || (channel !== "email" && channel !== "sms") || typeof address !== "string" || typeof allow !== "boolean") return fail("That did not save. Try again.");
  const known = (await clientAddresses(ctx.studio.id, clientId)).find((a) => a.channel === channel && a.address === address);
  if (!known) return fail("That address is no longer on this client.");
  if (allow) {
    const theirs = known.messaging.choices.filter((c) => c.channel === channel && !c.subscribed && c.method !== "studio");
    if (theirs.length) return fail("This person unsubscribed themselves, so only they can turn these back on.");
  }
  await setPreference({ studioId: ctx.studio.id, channel, address, kind: ALL_KINDS, subscribed: allow, method: "studio", changedBy: ctx.user.id });
  return { ok: true as const };
}
