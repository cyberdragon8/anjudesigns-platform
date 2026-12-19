import "server-only";
import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag, revalidateTag, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { suppliers } from "@/lib/db/schema";
import { getMarginSettings } from "@/lib/finance/margin-guard";
import { allRules, listProductTypes } from "./queries";

// What the catalogue screen needs besides the products themselves: the supplier and type lists for the filters,
// the discount rules and the studio's margin figure. They change rarely, so they are kept between searches and
// dropped by tag, per studio, when the action that changes them runs. A short lifetime is the backstop for
// changes made outside an action, such as a background import, and for other servers.

export const catalogueTags = {
  suppliers: (studioId: string) => `catalogue-suppliers:${studioId}`,
  types: (studioId: string) => `catalogue-types:${studioId}`,
  rules: (studioId: string) => `catalogue-rules:${studioId}`,
  margin: (studioId: string) => `catalogue-margin:${studioId}`,
};

const SHORT = { stale: 30, revalidate: 60, expire: 300 } as const;

/** Every supplier, by name, for the filters. */
export async function cachedSupplierOptions(studioId: string): Promise<{ id: string; name: string }[]> {
  "use cache";
  cacheLife(SHORT);
  cacheTag(catalogueTags.suppliers(studioId));
  return db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(eq(suppliers.studioId, studioId)).orderBy(asc(suppliers.name));
}

/** The product types the catalogue holds. New ones arrive as photos are described in the background. */
export async function cachedProductTypes(studioId: string): Promise<string[]> {
  "use cache";
  cacheLife(SHORT);
  cacheTag(catalogueTags.types(studioId));
  return listProductTypes(studioId);
}

export async function cachedRules(studioId: string): Promise<Awaited<ReturnType<typeof allRules>>> {
  "use cache";
  cacheLife(SHORT);
  cacheTag(catalogueTags.rules(studioId));
  return allRules(studioId);
}

export async function cachedMarginSettings(studioId: string): Promise<Awaited<ReturnType<typeof getMarginSettings>>> {
  "use cache";
  cacheLife(SHORT);
  cacheTag(catalogueTags.margin(studioId));
  return getMarginSettings(studioId);
}

/**
 * Drops a cached list so the next view reads it fresh. In an action this is updateTag, so the person who made the
 * change sees it straight away. Elsewhere (a route handler, a background job) it falls back to revalidateTag, and
 * outside a request entirely it does nothing and the short lifetime takes over.
 */
export function expireCatalogueTag(tag: string) {
  try {
    updateTag(tag);
  } catch {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Not in a request. The entry expires on its own within minutes.
    }
  }
}

export const catalogueSuppliersChanged = (studioId: string) => expireCatalogueTag(catalogueTags.suppliers(studioId));
export const catalogueTypesChanged = (studioId: string) => expireCatalogueTag(catalogueTags.types(studioId));
export const catalogueRulesChanged = (studioId: string) => expireCatalogueTag(catalogueTags.rules(studioId));
export const catalogueMarginChanged = (studioId: string) => expireCatalogueTag(catalogueTags.margin(studioId));
