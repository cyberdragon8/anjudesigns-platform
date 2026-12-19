"use server";

import { requirePermission } from "@/lib/auth/session";
import { audit } from "@/lib/db/audit";
import { jobs } from "@/lib/jobs/start";
import { allowRequest } from "@/lib/security/rate-limit";

// Rebuild Search Index: reads every record in the studio again and refreshes the assistant's index. Records that
// have not changed are skipped, so this is quick and cheap after the first time. Runs in the background.
export async function rebuildSearchIndex(): Promise<{ ok: true } | { ok: false; formError: string }> {
  const ctx = await requirePermission("studio.manage_team");
  if (!(await allowRequest(`knowledge-rebuild:${ctx.studio.id}`, 3, 60 * 60))) return { ok: false, formError: "The index has been rebuilt a few times in the last hour. Try again later." };
  await jobs.knowledgeSweep(ctx.studio.id);
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "assistant.index_rebuilt" }).catch(() => {});
  return { ok: true };
}
