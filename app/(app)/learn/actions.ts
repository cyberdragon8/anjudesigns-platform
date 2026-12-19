"use server";

import { z } from "zod";
import { getStep } from "@/content/learn/modules";
import { requireContext } from "@/lib/auth/session";
import { isMissingTable, recordStep } from "@/lib/learn/queries";

const stepId = z.string().min(3).max(120);

/** Marks a Learn step done for the person signed in, at the step's current version. */
export async function completeStep(input: unknown): Promise<{ ok: true; version: number } | { ok: false; formError: string }> {
  const ctx = await requireContext();
  if (ctx.role === "client") return { ok: false, formError: "Learn is for the studio team." };
  const parsed = stepId.safeParse(input);
  const step = parsed.success ? getStep(parsed.data) : undefined;
  if (!step || !step.roles.includes(ctx.role)) return { ok: false, formError: "That lesson step was not found." };
  try {
    await recordStep(ctx.studio.id, ctx.user.id, step.id);
  } catch (error) {
    if (isMissingTable(error)) return { ok: false, formError: "Progress cannot be saved just yet. Please try again later." };
    throw error;
  }
  return { ok: true, version: step.version };
}
