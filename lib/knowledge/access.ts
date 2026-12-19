// Who may read which passages of the knowledge index. Pure, so the rules are unit tested, and mirrored exactly by
// the SQL filter in lib/knowledge/retrieve.ts.
//
// Audiences follow lib/auth/permissions.ts:
// - client: written so the project's client could read it (help written for clients). Everyone on the team too.
// - team: projects, rooms at client prices, tasks, mail and so on. Needs "projects.manage".
// - catalogue: suppliers without their trade terms. Needs "suppliers.manage".
// - costs: trade cost, supplier discounts, pricing rules and margin. Needs "projects.view_costs".
// - finance: client invoices and supplier bills. Needs "studio.manage_accounting", so designers never get them.
// - admin: written for studio admins only, such as Learn lessons on running the team. Needs "studio.manage_team".
//
// Clients keep exactly the access they have today: none. The assistant route refuses them, and audiencesFor gives
// them only client passages on their own projects as a second line of defence.

import { can, type Actor } from "@/lib/auth/permissions";
import type { Audience } from "./types";

export type Viewer = {
  audiences: Audience[];
  // Projects the person may read. Null means every project in the studio (the studio team).
  projectIds: string[] | null;
};

export function audiencesFor(actor: Actor | null | undefined): Audience[] {
  if (!actor) return [];
  if (actor.platformRole !== "super_admin" && actor.role === "client") return ["client"];
  if (!can(actor, "projects.manage")) return [];
  const list: Audience[] = ["client", "team"];
  if (can(actor, "suppliers.manage")) list.push("catalogue");
  if (can(actor, "projects.view_costs")) list.push("costs");
  if (can(actor, "studio.manage_accounting")) list.push("finance");
  if (can(actor, "studio.manage_team")) list.push("admin");
  return list;
}

/** The viewer for a signed in person. Clients are limited to the projects they are on. */
export function viewerFor(actor: Actor | null | undefined, clientProjectIds: string[] = []): Viewer {
  const audiences = audiencesFor(actor);
  const isClient = actor?.platformRole !== "super_admin" && actor?.role === "client";
  return { audiences, projectIds: isClient ? clientProjectIds : null };
}

/** Whether a passage may be shown to a viewer. A passage outside every project (help) needs only its audience. */
export function canRead(chunk: { visibility: string; projectId: string | null }, viewer: Viewer): boolean {
  if (!viewer.audiences.includes(chunk.visibility as Audience)) return false;
  if (viewer.projectIds === null || chunk.projectId === null) return true;
  return viewer.projectIds.includes(chunk.projectId);
}

/** Keeps only what the viewer may read. Used on every search result, after the SQL filter, as a second check. */
export const readable = <T extends { visibility: string; projectId: string | null }>(chunks: T[], viewer: Viewer): T[] => chunks.filter((c) => canRead(c, viewer));
