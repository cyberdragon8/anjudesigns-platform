import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { auditLog, users } from "@/lib/db/schema";
import { setPreference, subscribedTo } from "@/lib/email/preferences";

// Whether each studio admin gets the monthly summary email. On unless they turn it off, on the Reports page or
// with the link in the email. Each choice is kept in the audit log, so there is a record of who changed it and
// when, and the latest choice wins. No table of its own is needed.

export const EMAIL_ON = "reports.monthly_email_on";
export const EMAIL_OFF = "reports.monthly_email_off";
export const EMAIL_SENT = "reports.monthly_email_sent";

// The latest choice for each person in the studio. People with no choice recorded are on. The choice now lives
// with every other optional message (lib/email/preferences); one made before that is read from the audit log.
export async function monthlyEmailChoices(studioId: string, userIds: string[]): Promise<Map<string, boolean>> {
  const out = new Map(userIds.map((id) => [id, true]));
  if (!userIds.length) return out;
  const people = await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, userIds));
  for (const person of people) out.set(person.id, await subscribedTo(studioId, person.email, "monthly_summary"));
  return out;
}

export async function monthlyEmailOn(studioId: string, userId: string) {
  return (await monthlyEmailChoices(studioId, [userId])).get(userId) ?? true;
}

export async function setMonthlyEmail(studioId: string, userId: string, on: boolean, via: "reports" | "email") {
  const [person] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (person) await setPreference({ studioId, address: person.email, kind: "monthly_summary", subscribed: on, method: via === "reports" ? "preference_centre" : "unsubscribe_link", changedBy: via === "reports" ? userId : null });
  // Still written here too: it is the record older links and reports read.
  await audit({ studioId, userId: via === "reports" ? userId : null, action: on ? EMAIL_ON : EMAIL_OFF, targetType: "user", targetId: userId, meta: { via } });
}

// Which months each person has already been sent, so a second run on the same day sends nothing new.
export async function monthsSent(studioId: string, month: string): Promise<Set<string>> {
  const rows = await db
    .select({ userId: auditLog.targetId, meta: auditLog.meta })
    .from(auditLog)
    .where(and(eq(auditLog.studioId, studioId), eq(auditLog.action, EMAIL_SENT)));
  return new Set(rows.filter((r) => r.meta?.month === month && r.userId).map((r) => r.userId as string));
}

// ---------- The unsubscribe link ----------

// Emails sent before every optional message shared one unsubscribe page carry this older link. It still works.
// New emails use the link from lib/email/unsubscribe-token.
// The link in each email turns the email off for that person only. It carries the studio and person, signed with
// the app's secret, so it cannot be changed to turn off someone else's email.
function secret() {
  const value = process.env.BETTER_AUTH_SECRET;
  if (!value) throw new Error("BETTER_AUTH_SECRET is not set");
  return value;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(`monthly-summary:${payload}`).digest("base64url");

export function unsubscribeToken(studioId: string, userId: string) {
  const payload = Buffer.from(JSON.stringify({ s: studioId, u: userId })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readUnsubscribeToken(token: string | null): { studioId: string; userId: string } | null {
  if (!token || token.length > 600) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { s?: unknown; u?: unknown };
    return typeof data.s === "string" && typeof data.u === "string" ? { studioId: data.s, userId: data.u } : null;
  } catch {
    return null;
  }
}
