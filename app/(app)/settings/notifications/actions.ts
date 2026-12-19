"use server";

import { requirePermission } from "@/lib/auth/session";
import { audit } from "@/lib/db/audit";
import { setWeeklyEmailEnabled } from "@/lib/weekly/generate";

// Each person turns their own Monday summary email on or off.
export async function setWeeklySummaryEmail(enabled: boolean) {
  const ctx = await requirePermission("projects.manage");
  if (typeof enabled !== "boolean") return { ok: false as const, formError: "That did not save. Try again." };
  await setWeeklyEmailEnabled(ctx.studio.id, ctx.user.id, enabled);
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "notifications.weekly_summary_email", targetType: "user", targetId: ctx.user.id, meta: { enabled } });
  return { ok: true as const, enabled };
}
