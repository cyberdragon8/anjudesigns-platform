import "server-only";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, products, projects, studioBranding, suppliers } from "@/lib/db/schema";

export type SetupStep = { key: string; title: string; text: string; href: string; done: boolean };

// What a new studio still has to do before its first project can run end to end. Each step is worked out
// from what is already saved, so it ticks itself off.
export async function setupSteps(studioId: string): Promise<SetupStep[]> {
  const one = sql<number>`1`;
  const [branding, team, supplier, product, project] = await Promise.all([
    db.select({ logo: studioBranding.logoPath }).from(studioBranding).where(eq(studioBranding.studioId, studioId)).limit(1),
    db.select({ one }).from(memberships).where(and(eq(memberships.studioId, studioId), ne(memberships.role, "client"))).limit(2),
    db.select({ one }).from(suppliers).where(eq(suppliers.studioId, studioId)).limit(1),
    db.select({ one }).from(products).where(eq(products.studioId, studioId)).limit(1),
    db.select({ one }).from(projects).where(eq(projects.studioId, studioId)).limit(1),
  ]);
  return [
    { key: "branding", title: "Upload Your Logo", text: "It appears on presentations, proposals and emails to clients.", href: "/settings/branding", done: Boolean(branding[0]?.logo) },
    { key: "team", title: "Add Your Team", text: "Invite the designers and admins who will work in the studio.", href: "/settings/team", done: team.length > 1 },
    { key: "suppliers", title: "Add a Supplier", text: "Record the trade discount each supplier gives you.", href: "/suppliers", done: supplier.length > 0 },
    { key: "catalogue", title: "Bring In Products", text: "Import a supplier's range from their website or a price list.", href: "/help/importing-products", done: product.length > 0 },
    { key: "project", title: "Start a Project", text: "Create one, or import a client proposal to start it.", href: "/projects", done: project.length > 0 },
  ];
}
