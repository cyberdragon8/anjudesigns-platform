import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { memberships, studios } from "@/lib/db/schema";
import { auth } from "./index";
import { can, type Action, type StudioRole } from "./permissions";

export type StudioContext = {
  user: { id: string; name: string; email: string; platformRole: string | null };
  studio: { id: string; name: string; slug: string };
  role: StudioRole;
};

// The Better Auth session for this request. One lookup per request.
const getAuthSession = cache(async () => auth.api.getSession({ headers: await headers() }));

// The signed-in user with their studio and role, or null. One lookup per request.
export const getContext = cache(async (): Promise<StudioContext | null> => {
  const session = await getAuthSession();
  if (!session) return null;

  const rows = await db
    .select({ role: memberships.role, studio: studios })
    .from(memberships)
    .innerJoin(studios, eq(memberships.studioId, studios.id))
    .where(eq(memberships.userId, session.user.id))
    .orderBy(memberships.createdAt)
    .limit(1);
  const membership = rows[0];
  if (!membership) return null;

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      platformRole: (session.user as { platformRole?: string | null }).platformRole ?? null,
    },
    studio: { id: membership.studio.id, name: membership.studio.name, slug: membership.studio.slug },
    role: membership.role,
  };
});

export async function requireContext(): Promise<StudioContext> {
  const ctx = await getContext();
  if (!ctx) redirect("/sign-in");
  return ctx;
}

export async function requirePermission(action: Action): Promise<StudioContext> {
  const ctx = await requireContext();
  if (!can({ platformRole: ctx.user.platformRole, role: ctx.role }, action)) redirect("/dashboard");
  return ctx;
}

// The id of the session this request is signed in with, so lists of devices can mark "This Device".
export const getCurrentSessionId = cache(async (): Promise<string | null> => {
  return (await getAuthSession())?.session.id ?? null;
});
