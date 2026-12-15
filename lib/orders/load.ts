import "server-only";
import { redirect } from "next/navigation";
import { can } from "@/lib/auth/permissions";
import { loadProject } from "@/lib/projects/load";

// Ordering shows supplier costs, so it needs the right to see costs as well as to manage projects.
export async function loadProjectForOrders(params: Promise<{ projectId: string }>) {
  const scope = await loadProject(params);
  if (!can({ platformRole: scope.ctx.user.platformRole, role: scope.ctx.role }, "projects.view_costs")) redirect(`/projects/${scope.project.id}`);
  return scope;
}
