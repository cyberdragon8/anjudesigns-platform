"use server";

import { randomUUID } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { memberships, sessions, users } from "@/lib/db/schema";
import { button, escapeHtml, layout, note, para, sendEmail } from "@/lib/email";
import { appOrigin } from "@/lib/presentations/notify";
import { teamInviteSchema, teamRoleSchema } from "@/lib/validation/team";

const fail = (formError: string) => ({ ok: false as const, formError });

export async function listTeam(studioId: string) {
  return db
    .select({ membershipId: memberships.id, userId: users.id, name: users.name, email: users.email, role: memberships.role, createdAt: memberships.createdAt })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.studioId, studioId), ne(memberships.role, "client")));
}

// Adds someone to the studio's team. They sign in with an emailed code like everyone else.
export async function inviteTeamMember(input: unknown) {
  const ctx = await requirePermission("studio.manage_team");
  const parsed = teamInviteSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const email = parsed.data.email.toLowerCase();

  let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (user) {
    const theirs = await db.select().from(memberships).where(eq(memberships.userId, user.id));
    if (theirs.some((m) => m.studioId !== ctx.studio.id)) return { ok: false as const, fieldErrors: { email: ["That email already has an account with another studio and cannot be added here yet."] } };
    const here = theirs.find((m) => m.studioId === ctx.studio.id);
    if (here && here.role !== "client") return { ok: false as const, fieldErrors: { email: ["That person is already on your team."] } };
    // A client who joins the team gets the team role. Their project invitations are kept.
    if (here) await db.update(memberships).set({ role: parsed.data.role }).where(eq(memberships.id, here.id));
    else await db.insert(memberships).values({ studioId: ctx.studio.id, userId: user.id, role: parsed.data.role });
  } else {
    [user] = await db.insert(users).values({ id: randomUUID(), email, name: parsed.data.name, emailVerified: true }).returning();
    await db.insert(memberships).values({ studioId: ctx.studio.id, userId: user.id, role: parsed.data.role });
  }
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "team.member_added", targetType: "user", targetId: user.id, meta: { role: parsed.data.role } });

  const link = `${await appOrigin()}/sign-in`;
  let emailed = true;
  try {
    await sendEmail({
      to: email,
      subject: `You Have Been Added to ${ctx.studio.name} on Studio Anju`,
      text: `Hi ${parsed.data.name.split(" ")[0]},\n\n${ctx.user.name} has added you to ${ctx.studio.name} on Studio Anju.\n\nSign in with this email address:\n${link}\n\nThere is no password. We will email you a one time code.`,
      html: layout(
        "Welcome to the Team",
        `${para(`Hi ${escapeHtml(parsed.data.name.split(" ")[0])},`)}${para(`${escapeHtml(ctx.user.name)} has added you to ${escapeHtml(ctx.studio.name)} on Studio Anju, where the studio runs every project from brief to delivery.`, true)}${button(link, "Sign In")}${note("Sign in with this email address. There is no password. We will email you a one time code.")}`,
        { eyebrow: ctx.studio.name, preheader: `${ctx.user.name} has added you to ${ctx.studio.name}.` },
      ),
    });
  } catch (error) {
    console.error("Team invite email failed", error);
    emailed = false;
  }
  return { ok: true as const, emailed };
}

async function adminCount(studioId: string) {
  return (await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.studioId, studioId), eq(memberships.role, "studio_admin")))).length;
}

async function target(studioId: string, membershipId: string) {
  if (!z.uuid().safeParse(membershipId).success) return null;
  const [row] = await db.select().from(memberships).where(and(eq(memberships.studioId, studioId), eq(memberships.id, membershipId), ne(memberships.role, "client"))).limit(1);
  return row ?? null;
}

export async function changeTeamRole(membershipId: string, roleInput: unknown) {
  const ctx = await requirePermission("studio.manage_team");
  const role = teamRoleSchema.safeParse(roleInput);
  const member = await target(ctx.studio.id, membershipId);
  if (!role.success || !member) return fail("That person is no longer on the team.");
  if (member.role === role.data) return { ok: true as const };
  if (member.userId === ctx.user.id) return fail("You cannot change your own role. Ask another studio admin.");
  // A studio must always have someone who can manage it.
  if (member.role === "studio_admin" && (await adminCount(ctx.studio.id)) <= 1) return fail("A studio needs at least one studio admin.");
  await db.update(memberships).set({ role: role.data }).where(eq(memberships.id, member.id));
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "team.role_changed", targetType: "user", targetId: member.userId, meta: { from: member.role, to: role.data } });
  return { ok: true as const };
}

export async function removeTeamMember(membershipId: string) {
  const ctx = await requirePermission("studio.manage_team");
  const member = await target(ctx.studio.id, membershipId);
  if (!member) return fail("That person is no longer on the team.");
  if (member.userId === ctx.user.id) return fail("You cannot remove yourself. Ask another studio admin.");
  if (member.role === "studio_admin" && (await adminCount(ctx.studio.id)) <= 1) return fail("A studio needs at least one studio admin.");
  await db.delete(memberships).where(eq(memberships.id, member.id));
  // Sign them out everywhere straight away.
  await db.delete(sessions).where(eq(sessions.userId, member.userId));
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "team.member_removed", targetType: "user", targetId: member.userId, meta: { role: member.role } });
  return { ok: true as const };
}
