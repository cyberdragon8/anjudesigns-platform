import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { auditLog } from "@/lib/db/schema";

// Whether each studio admin gets the monthly summary email. On unless they turn it off, on the Reports page or
// with the link in the email. Each choice is kept in the audit log, so there is a record of who changed it and
// when, and the latest choice wins. No table of its own is needed.

export const EMAIL_ON = "reports.monthly_email_on";
export const EMAIL_OFF = "reports.monthly_email_off";
export const EMAIL_SENT = "reports.monthly_email_sent";

// The latest choice for each person in the studio. People with no choice recorded are on.
export async function monthlyEmailChoices(studioId: string, userIds: string[]): Promise<Map<string, boolean>> {
  const out = new Map(userIds.map((id) => [id, true]));
  if (!userIds.length) return out;
  const rows = await db
    .select({ userId: auditLog.targetId, action: auditLog.action })
    .from(auditLog)
    .where(and(eq(auditLog.studioId, studioId), eq(auditLog.targetType, "user"), inArray(auditLog.targetId, userIds), inArray(auditLog.action, [EMAIL_ON, EMAIL_OFF])))
    .orderBy(desc(auditLog.createdAt));
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row.userId || seen.has(row.userId)) continue;
    seen.add(row.userId);
    out.set(row.userId, row.action === EMAIL_ON);
  }
  return out;
}

export async function monthlyEmailOn(studioId: string, userId: string) {
  return (await monthlyEmailChoices(studioId, [userId])).get(userId) ?? true;
}

export async function setMonthlyEmail(studioId: string, userId: string, on: boolean, via: "reports" | "email") {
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
