import { parseDimensions } from "./dimensions";
import { parseMoney } from "@/lib/pricing/money";
import { clip, stripHtml, type ScrapedProduct } from "./types";

// Shopify stores publish their catalogue as JSON at /products.json and /collections/<name>/products.json.

export const SHOPIFY_PAGE_SIZE = 250;

// Turns a shop or collection address into its product feed address for a given page.
export function shopifyFeedUrl(startUrl: string, page: number): string {
  const url = new URL(startUrl);
  const collection = url.pathname.match(/^\/collections\/([^/]+)/)?.[1];
  const path = collection && collection !== "all" ? `/collections/${collection}/products.json` : "/products.json";
  return `${url.origin}${path}?limit=${SHOPIFY_PAGE_SIZE}&page=${page}`;
}

type ShopifyVariant = { id?: number | string; title?: string; sku?: string | null; price?: string | number | null; available?: boolean };
type ShopifyProduct = { id?: number | string; handle?: string; title?: string; vendor?: string; product_type?: string; body_html?: string; images?: { src?: string }[]; variants?: ShopifyVariant[] };

export function parseShopifyProducts(json: unknown, origin: string): ScrapedProduct[] {
  const list = (json as { products?: ShopifyProduct[] } | null)?.products;
  if (!Array.isArray(list)) return [];
  const out: ScrapedProduct[] = [];
  for (const p of list) {
    if (!p?.handle || !p.title) continue;
    const variants = (p.variants ?? [])
      .filter((v) => v?.id != null)
      .map((v) => ({
        externalId: String(v.id),
        sku: clip(v.sku, 80),
        name: !v.title || v.title === "Default Title" ? "Standard" : v.title.slice(0, 160),
        retailCents: v.price == null ? null : parseMoney(String(v.price)),
        tradeCents: null,
        available: v.available !== false,
      }));
    if (!variants.length) continue;
    out.push({
      externalId: p.handle,
      name: p.title.slice(0, 200),
      brand: clip(p.vendor, 120),
      category: clip(p.product_type, 120),
      description: clip(stripHtml(p.body_html), 4000),
      sizes: parseDimensions(stripHtml(p.body_html)),
      url: `${origin}/products/${p.handle}`,
      imageUrl: clip(p.images?.[0]?.src, 1000),
      variants,
    });
  }
  return out;
}
