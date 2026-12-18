import { pictureKey, type ClippedPage } from "./extract";

// Compares a saved product with a fresh reading of its supplier page. Pure, so it is covered by unit tests.

export type Change<T> = { before: T; after: T };
export type VariantDiff = { variantId: string; label: string; price: Change<number | null> | null; availability: Change<boolean> | null };
export type RefreshDiff = { name: Change<string> | null; image: Change<string | null> | null; variants: VariantDiff[] };

export type SavedProduct = { name: string; imageUrl: string | null; variants: { id: string; sku: string | null; name: string; retailCents: number | null; available: boolean }[] };

const same = (a: string | null, b: string | null) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

export function diffProduct(saved: SavedProduct, page: ClippedPage): RefreshDiff {
  // A price in another currency is never compared with a price in Australian dollars.
  const comparable = !page.currency || page.currency === "AUD";
  const variants: VariantDiff[] = [];
  for (const variant of saved.variants) {
    // Options are matched on their code, then their name. A product with one form is matched to the page's own price.
    const match = page.variants.find((v) => v.sku && variant.sku && same(v.sku, variant.sku)) ?? (saved.variants.length > 1 ? page.variants.find((v) => same(v.name, variant.name)) : null);
    const single = saved.variants.length === 1;
    if (!match && !single) continue;
    const price = match ? match.retailCents : page.priceCents;
    const available = match ? match.available : page.available;
    const priceChange = comparable && price != null && price !== variant.retailCents ? { before: variant.retailCents, after: price } : null;
    const availabilityChange = available !== variant.available ? { before: variant.available, after: available } : null;
    if (priceChange || availabilityChange) variants.push({ variantId: variant.id, label: variant.name, price: priceChange, availability: availabilityChange });
  }
  const picture = page.images[0] ?? null;
  return {
    name: page.name && page.name !== saved.name ? { before: saved.name, after: page.name } : null,
    image: picture && (!saved.imageUrl || pictureKey(picture) !== pictureKey(saved.imageUrl)) ? { before: saved.imageUrl, after: picture } : null,
    variants,
  };
}

export const hasChanges = (diff: RefreshDiff) => Boolean(diff.name || diff.image || diff.variants.length);
