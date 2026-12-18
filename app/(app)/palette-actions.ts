"use server";

import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { articlesFor } from "@/content/help/registry";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { productTypeName } from "@/lib/catalogue/product-types";
import { smartSearch } from "@/lib/catalogue/search";
import { productImageSrc } from "@/lib/catalogue/upsert";
import { db } from "@/lib/db";
import { clients, projects, rooms, suppliers } from "@/lib/db/schema";
import { formatMoney } from "@/lib/pricing/money";

export type PaletteResults = {
  projects: { id: string; name: string; detail: string | null }[];
  rooms: { id: string; name: string; projectId: string; projectName: string }[];
  clients: { id: string; name: string }[];
  suppliers: { id: string; name: string }[];
  help: { slug: string; title: string; summary: string }[];
  products: { id: string; name: string; detail: string; price: string | null; image: string | null }[];
};

const empty: PaletteResults = { projects: [], rooms: [], clients: [], suppliers: [], help: [], products: [] };
const like = (term: string) => `%${term.replace(/[%_\\]/g, "\\$&")}%`;

// The name of the project a page belongs to, so Ask AI's starter questions can name it. Studio users only.
export async function paletteProjectName(input: unknown): Promise<string | null> {
  const ctx = await getContext();
  if (!ctx || !z.uuid().safeParse(input).success) return null;
  if (!can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage")) return null;
  const [row] = await db
    .select({ name: projects.name })
    .from(projects)
    .where(and(eq(projects.studioId, ctx.studio.id), eq(projects.id, input as string)))
    .limit(1);
  return row?.name ?? null;
}

// One search for the command palette: projects, rooms, clients, suppliers, help and products.
// Studio users only. Clients never reach the palette, and get nothing back if they call this.
export async function paletteSearch(input: unknown): Promise<PaletteResults> {
  const ctx = await getContext();
  if (!ctx || typeof input !== "string") return empty;
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  if (!can(actor, "projects.manage")) return empty;
  const q = input.replace(/\s+/g, " ").trim().slice(0, 100);
  if (q.length < 2) return empty;
  const studioId = ctx.studio.id;
  const term = like(q);
  const words = q.toLowerCase().split(" ");
  const canCatalogue = can(actor, "suppliers.manage");

  const [projectRows, roomRows, clientRows, supplierRows, productResult] = await Promise.all([
    db
      .select({ id: projects.id, name: projects.name, clientName: clients.name })
      .from(projects)
      .leftJoin(clients, eq(projects.clientId, clients.id))
      .where(and(eq(projects.studioId, studioId), or(ilike(projects.name, term), ilike(clients.name, term), ilike(projects.siteAddress, term))))
      .orderBy(desc(projects.updatedAt))
      .limit(5),
    db
      .select({ id: rooms.id, name: rooms.name, projectId: projects.id, projectName: projects.name })
      .from(rooms)
      .innerJoin(projects, eq(rooms.projectId, projects.id))
      .where(and(eq(rooms.studioId, studioId), or(ilike(rooms.name, term), ilike(projects.name, term))))
      .orderBy(desc(projects.updatedAt), asc(rooms.sortOrder))
      .limit(5),
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .where(and(eq(clients.studioId, studioId), or(ilike(clients.name, term), ilike(clients.email, term))))
      .orderBy(asc(clients.name))
      .limit(4),
    canCatalogue
      ? db
          .select({ id: suppliers.id, name: suppliers.name })
          .from(suppliers)
          .where(and(eq(suppliers.studioId, studioId), ilike(suppliers.name, term)))
          .orderBy(asc(suppliers.name))
          .limit(4)
      : Promise.resolve([]),
    canCatalogue ? smartSearch(studioId, { q }, 6).catch(() => null) : Promise.resolve(null),
  ]);

  const help = articlesFor(ctx.role)
    .filter((a) => {
      const text = `${a.title} ${a.summary} ${a.keywords.join(" ")}`.toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .slice(0, 4)
    .map(({ slug, title, summary }) => ({ slug, title, summary }));

  return {
    projects: projectRows.map((p) => ({ id: p.id, name: p.name, detail: p.clientName })),
    rooms: roomRows,
    clients: clientRows,
    suppliers: supplierRows,
    help,
    products: (productResult?.rows ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      detail: [p.supplierName, p.productType ? productTypeName(p.productType) : p.category].filter(Boolean).join(", "),
      price: p.minRetailCents == null ? null : formatMoney(p.minRetailCents),
      image: productImageSrc(p) ?? null,
    })),
  };
}
