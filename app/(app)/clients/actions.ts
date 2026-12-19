"use server";

import { reindexSoon } from "@/lib/knowledge/sync";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { clients, projectMembers, projects, users } from "@/lib/db/schema";
import { emailPortalWelcome } from "@/lib/portal/access";
import { blank, clientSchema } from "@/lib/validation/projects";
import { isEmailAddress } from "@/lib/validation/common";

export async function saveClient(clientId: string | null, input: unknown) {
  const ctx = await requirePermission("projects.manage");
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const d = parsed.data;
  const values = { name: d.name, email: blank(d.email.toLowerCase()), phone: blank(d.phone), address: blank(d.address), notes: blank(d.notes) };

  if (clientId) {
    const updated = await db
      .update(clients)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(clients.studioId, ctx.studio.id), eq(clients.id, clientId)))
      .returning({ id: clients.id });
    if (!updated[0]) return { ok: false as const, formError: "That client no longer exists." };
    await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "client.updated", targetType: "client", targetId: clientId });
    reindexSoon({ type: "client", id: clientId });
    return { ok: true as const, id: clientId };
  }

  const [row] = await db.insert(clients).values({ studioId: ctx.studio.id, ...values }).returning({ id: clients.id });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "client.created", targetType: "client", targetId: row.id });
  reindexSoon({ type: "client", id: row.id });
  return { ok: true as const, id: row.id };
}

// ----- Client portal access -----

// The client's projects that this person can see, checked against the studio.
async function portalScope(clientId: string, userId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!z.uuid().safeParse(clientId).success || !userId || userId.length > 100) return null;
  const rows = await db
    .select({ projectId: projects.id, projectName: projects.name, memberId: projectMembers.id, name: users.name, email: users.email })
    .from(projectMembers)
    .innerJoin(projects, and(eq(projectMembers.projectId, projects.id), eq(projects.studioId, ctx.studio.id)))
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(and(eq(projectMembers.studioId, ctx.studio.id), eq(projectMembers.userId, userId), eq(projects.clientId, clientId)));
  return rows.length ? { ctx, rows } : null;
}

// Emails someone with portal access a reminder of how to sign in and what they can see.
export async function sendPortalInvite(clientId: string, userId: string) {
  const s = await portalScope(clientId, userId);
  if (!s) return { ok: false as const, formError: "That person no longer has access to this client's projects." };
  const person = s.rows[0];
  const sent = await emailPortalWelcome({ studioId: s.ctx.studio.id, to: person.email, name: person.name, studioName: s.ctx.studio.name, projectNames: s.rows.map((r) => r.projectName) });
  await audit({ studioId: s.ctx.studio.id, userId: s.ctx.user.id, action: "client.portal_invite_sent", targetType: "client", targetId: clientId, meta: { to: person.email } });
  return sent ? { ok: true as const } : { ok: false as const, formError: "The email could not be sent just now. Try again in a moment." };
}

// Takes away someone's access to every one of this client's projects. Their comments and signatures are kept.
export async function removePortalAccess(clientId: string, userId: string) {
  const s = await portalScope(clientId, userId);
  if (!s) return { ok: false as const, formError: "That person no longer has access to this client's projects." };
  await db.delete(projectMembers).where(and(eq(projectMembers.studioId, s.ctx.studio.id), inArray(projectMembers.id, s.rows.map((r) => r.memberId))));
  for (const r of s.rows) await audit({ studioId: s.ctx.studio.id, userId: s.ctx.user.id, action: "project.client_removed", targetType: "project", targetId: r.projectId });
  return { ok: true as const };
}

// Sends the welcome email after someone is given access from the client page.
export async function sendPortalWelcomeFor(clientId: string, email: string) {
  const ctx = await requirePermission("projects.manage");
  if (!z.uuid().safeParse(clientId).success || !isEmailAddress(email)) return { ok: false as const };
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  if (!user) return { ok: false as const };
  const s = await portalScope(clientId, user.id);
  if (!s || s.ctx.studio.id !== ctx.studio.id) return { ok: false as const };
  const person = s.rows[0];
  const sent = await emailPortalWelcome({ studioId: ctx.studio.id, to: person.email, name: person.name, studioName: ctx.studio.name, projectNames: s.rows.map((r) => r.projectName) });
  return { ok: sent };
}
