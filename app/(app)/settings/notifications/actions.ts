"use server";

import { requireContext, requirePermission } from "@/lib/auth/session";
import { audit } from "@/lib/db/audit";
import { optionalKindsFor } from "@/lib/email/kinds";
import { setPreference } from "@/lib/email/preferences";
import { setMonthlyEmail } from "@/lib/reports/email-preference";
import { setWeeklyEmailEnabled } from "@/lib/weekly/generate";

const failed = { ok: false as const, formError: "That did not save. Try again." };

// Each person turns their own Monday summary email on or off.
export async function setWeeklySummaryEmail(enabled: boolean) {
  const ctx = await requirePermission("projects.manage");
  if (typeof enabled !== "boolean") return failed;
  await setWeeklyEmailEnabled(ctx.studio.id, ctx.user.id, enabled);
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "notifications.weekly_summary_email", targetType: "user", targetId: ctx.user.id, meta: { enabled } });
  return { ok: true as const, enabled };
}

/**
 * Turns one kind of optional message on or off for the signed in person, at their own email address. Only the
 * kinds their role can be sent are accepted. The change applies to the very next message.
 */
export async function setMessagePreference(kindId: string, enabled: boolean) {
  const ctx = await requireContext();
  if (typeof enabled !== "boolean" || typeof kindId !== "string") return failed;
  const kind = optionalKindsFor(ctx.role === "client" ? "client" : "studio_user").find((k) => k.id === kindId);
  if (!kind || (kind.id === "monthly_summary" && ctx.role !== "studio_admin")) return failed;
  // These two also keep their older records in step.
  if (kind.id === "weekly_summary") await setWeeklyEmailEnabled(ctx.studio.id, ctx.user.id, enabled);
  else if (kind.id === "monthly_summary") await setMonthlyEmail(ctx.studio.id, ctx.user.id, enabled, "reports");
  else await setPreference({ studioId: ctx.studio.id, address: ctx.user.email, kind: kind.id, subscribed: enabled, method: "preference_centre", changedBy: ctx.user.id });
  return { ok: true as const, enabled };
}
