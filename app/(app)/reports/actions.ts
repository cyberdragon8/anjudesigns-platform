"use server";

import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";
import { monthlyEmailOn, setMonthlyEmail } from "@/lib/reports/email-preference";

// Turns this studio admin's monthly summary email on or off. Each person decides for themselves.
export async function setMonthlySummary(input: unknown) {
  const ctx = await requireContext();
  if (!can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_team")) return { ok: false as const, formError: "Only studio admins get the monthly summary." };
  const parsed = z.boolean().safeParse(input);
  if (!parsed.success) return { ok: false as const, formError: "That change could not be read." };
  if ((await monthlyEmailOn(ctx.studio.id, ctx.user.id)) !== parsed.data) await setMonthlyEmail(ctx.studio.id, ctx.user.id, parsed.data, "reports");
  return { ok: true as const, on: parsed.data };
}
