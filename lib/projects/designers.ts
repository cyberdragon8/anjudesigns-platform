import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, users } from "@/lib/db/schema";

/** The studio's own people (admins and designers), who can be put in charge of a project. Clients are never listed. */
export function listDesigners(studioId: string) {
  return db
    .select({ id: users.id, name: users.name })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.studioId, studioId), inArray(memberships.role, ["studio_admin", "designer"])))
    .orderBy(asc(users.name));
}
