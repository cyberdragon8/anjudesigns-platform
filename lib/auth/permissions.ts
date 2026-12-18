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

/** Every permission, in the order the Roles and Permissions table lists them. */
export const allActions: readonly Action[] = matrix.studio_admin;

/** What a role can do. */
export function permissionsFor(role: StudioRole): readonly Action[] {
  return matrix[role];
}

/** Each permission in plain words, for the Team pages. */
export const actionLabels: Record<Action, { name: string; detail: string }> = {
  "studio.manage_team": { name: "Manage the team", detail: "Add and remove people, change roles and sign people out." },
  "studio.manage_branding": { name: "Change studio branding", detail: "Logos and colours on presentations, proposals and emails." },
  "studio.manage_pricing_policy": { name: "Set margin and client pricing", detail: "The target margin and how client prices are worked out." },
  "studio.manage_accounting": { name: "Manage accounting", detail: "Connect Xero, approve and pay supplier bills." },
  "suppliers.manage": { name: "Manage suppliers and the catalogue", detail: "Trade discounts, product imports and price lists." },
  "projects.manage": { name: "Run projects", detail: "Briefs, selections, renders, presentations and orders." },
  "projects.view_costs": { name: "See trade cost and margin", detail: "Supplier prices, discounts and studio margin." },
  "presentations.review": { name: "Review presentations", detail: "View, comment on and approve what is shared." },
  "support.request": { name: "Contact support", detail: "Send a request to the Studio Anju team." },
};
