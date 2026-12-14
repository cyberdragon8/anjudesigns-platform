import { parseMoney } from "@/lib/pricing/money";
import { clip, stripHtml, type ScrapedProduct, type ScrapedVariant } from "./types";

// Many shops describe each product in a schema.org "Product" block inside the page. This reads those blocks.

type Node = Record<string, unknown>;
const asArray = <T>(value: T | T[] | undefined | null): T[] => (value == null ? [] : Array.isArray(value) ? value : [value]);
const text = (value: unknown): string | null => (typeof value === "string" ? value : typeof value === "number" ? String(value) : value && typeof value === "object" && "name" in value ? text((value as Node).name) : null);
const isType = (node: Node, type: string) => asArray(node["@type"] as string | string[]).includes(type);

function collect(node: unknown, found: Node[]) {
  if (Array.isArray(node)) return node.forEach((n) => collect(n, found));
  if (!node || typeof node !== "object") return;
  const n = node as Node;
  if (isType(n, "Product") || isType(n, "ProductGroup")) found.push(n);
  if (n["@graph"]) collect(n["@graph"], found);
}

function offerVariant(offer: Node, fallbackId: string, index: number): ScrapedVariant {
  const price = offer.price ?? (offer.priceSpecification as Node | undefined)?.price ?? offer.lowPrice;
  const availability = String(offer.availability ?? "");
  const sku = text(offer.sku);
  return {
    externalId: sku ?? `${fallbackId}#${index}`,
    sku: clip(sku, 80),
    name: clip(text(offer.name), 160) ?? "Standard",
    retailCents: price == null ? null : parseMoney(String(price)),
    tradeCents: null,
    available: !/OutOfStock|Discontinued|SoldOut/i.test(availability),
  };
}

export function parseJsonLdProducts(html: string, pageUrl: string): ScrapedProduct[] {
  const nodes: Node[] = [];
  for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collect(JSON.parse(match[1].trim()), nodes);
    } catch {
      // A broken block on the page is skipped.
    }
  }

  const out: ScrapedProduct[] = [];
  for (const node of nodes) {
    const name = text(node.name);
    if (!name) continue;
    const url = text(node.url) ?? pageUrl;
    const sku = text(node.sku) ?? text(node.productID);
    const externalId = sku ?? new URL(url, pageUrl).pathname;
    // A product group lists its options as variants, each with its own offer.
    const offerNodes = isType(node, "ProductGroup") ? asArray(node.hasVariant as Node[]).flatMap((v) => asArray(v.offers as Node[]).map((o) => ({ ...o, name: o.name ?? v.name, sku: o.sku ?? v.sku }))) : asArray(node.offers as Node[]).flatMap((o) => (isType(o, "AggregateOffer") && o.offers ? asArray(o.offers as Node[]) : [o]));
    const variants = offerNodes.map((o, i) => offerVariant(o, externalId, i));
    if (!variants.length) variants.push({ externalId, sku: clip(sku, 80), name: "Standard", retailCents: null, tradeCents: null, available: true });
    const image = asArray(node.image as unknown[])[0];
    let absoluteUrl: string;
    try {
      absoluteUrl = new URL(url, pageUrl).toString();
    } catch {
      absoluteUrl = pageUrl;
    }
    out.push({
      externalId: externalId.slice(0, 300),
      name: name.slice(0, 200),
      brand: clip(text(node.brand), 120),
      category: clip(text(node.category), 120),
      description: clip(stripHtml(text(node.description)), 4000),
      url: absoluteUrl,
      imageUrl: clip(typeof image === "string" ? image : text((image as Node | undefined)?.url), 1000),
      variants,
    });
  }
  return out;
}
