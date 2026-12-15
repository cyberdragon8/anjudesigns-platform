export type StudioRole = "studio_admin" | "designer" | "client";
export type PlatformRole = "super_admin";

export type Action =
  | "studio.manage_team"
  | "studio.manage_branding"
  | "studio.manage_pricing_policy"
  | "studio.manage_accounting"
  | "suppliers.manage"
  | "projects.manage"
  | "projects.view_costs"
  | "presentations.review"
  | "support.request";

export type Actor = {
  platformRole?: string | null;
  role?: StudioRole | null;
};

const matrix: Record<StudioRole, readonly Action[]> = {
  studio_admin: [
    "studio.manage_team",
    "studio.manage_branding",
    "studio.manage_pricing_policy",
    "studio.manage_accounting",
    "suppliers.manage",
    "projects.manage",
    "projects.view_costs",
    "presentations.review",
    "support.request",
  ],
  designer: ["suppliers.manage", "projects.manage", "projects.view_costs", "presentations.review", "support.request"],
  // Clients never see trade cost or margin.
  client: ["presentations.review", "support.request"],
};

export function can(actor: Actor | null | undefined, action: Action): boolean {
  if (!actor) return false;
  if (actor.platformRole === "super_admin") return true;
  if (!actor.role) return false;
  return matrix[actor.role].includes(action);
}

export const roleLabels: Record<StudioRole, string> = {
  studio_admin: "Studio Admin",
  designer: "Designer",
  client: "Client",
};
