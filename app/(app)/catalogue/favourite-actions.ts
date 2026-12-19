"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { favouriteCollectionProducts, favouriteCollections, productFavourites, products } from "@/lib/db/schema";
import { getCollection } from "@/lib/sourcing/queries";
import { collectionSchema } from "@/lib/validation/sourcing";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();
const gone = fail("That product is no longer in the catalogue.");

async function productIn(studioId: string, productId: string) {
  if (!uuid.safeParse(productId).success) return false;
  const [row] = await db.select({ id: products.id }).from(products).where(and(eq(products.studioId, studioId), eq(products.id, productId))).limit(1);
  return Boolean(row);
}

// Stars or unstars a product for the whole studio. Removing the star also takes it out of every collection.
export async function setFavourite(productId: string, on: boolean) {
  const ctx = await requirePermission("suppliers.manage");
  if (!(await productIn(ctx.studio.id, productId))) return gone;
  if (on) {
    await db.insert(productFavourites).values({ studioId: ctx.studio.id, productId, createdBy: ctx.user.id }).onConflictDoNothing();
  } else {
    await db.delete(productFavourites).where(and(eq(productFavourites.studioId, ctx.studio.id), eq(productFavourites.productId, productId)));
    await db.delete(favouriteCollectionProducts).where(and(eq(favouriteCollectionProducts.studioId, ctx.studio.id), eq(favouriteCollectionProducts.productId, productId)));
  }
  return { ok: true as const, on };
}

export async function createCollection(input: unknown) {
  const ctx = await requirePermission("suppliers.manage");
  const parsed = collectionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const existing = await db.select({ id: favouriteCollections.id, name: favouriteCollections.name }).from(favouriteCollections).where(eq(favouriteCollections.studioId, ctx.studio.id));
  if (existing.some((c) => c.name.toLowerCase() === parsed.data.name.toLowerCase())) return { ok: false as const, fieldErrors: { name: ["There is already a collection with that name"] } };
  if (existing.length >= 100) return fail("A studio can have up to 100 collections.");
  const [row] = await db.insert(favouriteCollections).values({ studioId: ctx.studio.id, name: parsed.data.name, createdBy: ctx.user.id }).returning({ id: favouriteCollections.id });
  return { ok: true as const, id: row.id };
}

export async function deleteCollection(collectionId: string) {
  const ctx = await requirePermission("suppliers.manage");
  if (!uuid.safeParse(collectionId).success) return fail("That collection no longer exists.");
  // The products stay starred. Only the grouping goes.
  await db.delete(favouriteCollections).where(and(eq(favouriteCollections.studioId, ctx.studio.id), eq(favouriteCollections.id, collectionId)));
  return { ok: true as const };
}

// Puts a product in a collection or takes it out. Adding it also stars it, since a collection is a group of favourites.
export async function setInCollection(collectionId: string, productId: string, on: boolean) {
  const ctx = await requirePermission("suppliers.manage");
  if (!uuid.safeParse(collectionId).success || !(await getCollection(ctx.studio.id, collectionId))) return fail("That collection no longer exists.");
  if (!(await productIn(ctx.studio.id, productId))) return gone;
  if (on) {
    await db.insert(productFavourites).values({ studioId: ctx.studio.id, productId, createdBy: ctx.user.id }).onConflictDoNothing();
    await db.insert(favouriteCollectionProducts).values({ studioId: ctx.studio.id, collectionId, productId }).onConflictDoNothing();
  } else {
    await db.delete(favouriteCollectionProducts).where(and(eq(favouriteCollectionProducts.studioId, ctx.studio.id), eq(favouriteCollectionProducts.collectionId, collectionId), eq(favouriteCollectionProducts.productId, productId)));
  }
  return { ok: true as const, on };
}
