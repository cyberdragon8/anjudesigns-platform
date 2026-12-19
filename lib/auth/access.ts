import "server-only";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, projectMembers, users } from "@/lib/db/schema";

/**
 * Whether a person may sign in at all: a platform operator, a member of a studio's team (admin or designer), or a
 * client who is still on at least one project. Someone removed from every studio and project keeps their record
 * (for history) but gets no sign in code and cannot open a session, even with a passkey.
 */
export async function hasActiveAccess(by: { userId: string } | { email: string }): Promise<boolean> {
  const [user] = await db
    .select({ id: users.id, platformRole: users.platformRole })
    .from(users)
    .where("userId" in by ? eq(users.id, by.userId) : eq(sql`lower(${users.email})`, by.email.trim().toLowerCase()))
    .limit(1);
  if (!user) return false;
  if (user.platformRole === "super_admin") return true;
  const [team] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, user.id), ne(memberships.role, "client")))
    .limit(1);
  if (team) return true;
  const [project] = await db.select({ id: projectMembers.id }).from(projectMembers).where(eq(projectMembers.userId, user.id)).limit(1);
  return Boolean(project);
}
