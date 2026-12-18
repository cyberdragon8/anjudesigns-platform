// Works out the product a page is about from what the page says about itself: its schema.org product data,
// its link preview tags and common product markup. Pure functions with no browser APIs, so the same file is
// covered by the platform's unit tests.

export const MAX_IMAGES = 6;
export const MAX_DOCUMENTS = 10;

const asArray = (value) => (value == null ? [] : Array.isArray(value) ? value : [value]);
const text = (value) => (typeof value === "string" && value.trim() ? value.trim() : typeof value === "number" ? String(value) : value && typeof value === "object" && "name" in value ? text(value.name) : null);
const clean = (value) => String(value ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const clip = (value, max) => {
  const out = clean(value);
  return out ? out.slice(0, max) : "";
};

export function absoluteUrl(value, pageUrl) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim(), pageUrl);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString().slice(0, 1000) : null;
  } catch {
    return null;
  }
}

// The same page with or without a #fragment is one page. Used as the key for notes and drafts.
export function pageKey(url) {
  try {
    const u = new URL(url);
    u.hash = "";
    return u.toString();
  } catch {
    return String(url);
  }
}

// "1,299.00", "$1299" or 1299 as plain text like "1299.00". Empty when it is not an amount.
export function priceText(value) {
  if (value == null) return "";
  const cleaned = String(value).replace(/[^\d.,]/g, "").replace(/,(?=\d{3}(\D|$))/g, "");
  const match = cleaned.match(/^\d+(\.\d{1,2})?/);
  if (!match) return "";
  const amount = Number(match[0]);
  return Number.isFinite(amount) ? (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)) : "";
}

function productNodes(blocks) {
  const found = [];
  const collect = (node) => {
    if (Array.isArray(node)) return node.forEach(collect);
    if (!node || typeof node !== "object") return;
    const types = asArray(node["@type"]);
    if (types.includes("Product") || types.includes("ProductGroup")) found.push(node);
    if (node["@graph"]) collect(node["@graph"]);
  };
  for (const block of blocks ?? []) {
    try {
      collect(JSON.parse(block));
    } catch {
      // A broken block on the page is skipped.
    }
  }
  return found;
}

function offersOf(node) {
  const direct = asArray(node.offers).flatMap((o) => (o && o.offers ? asArray(o.offers).concat(o) : [o]));
  const fromVariants = asArray(node.hasVariant).flatMap((v) => asArray(v && v.offers));
  return direct.concat(fromVariants).filter((o) => o && typeof o === "object");
}

function pictures(value, pageUrl) {
  return asArray(value)
    .map((entry) => absoluteUrl(typeof entry === "string" ? entry : entry && typeof entry === "object" ? (text(entry.url) ?? text(entry.contentUrl)) : null, pageUrl))
    .filter(Boolean);
}

const NOT_A_PRODUCT_PICTURE = /(logo|icon|sprite|placeholder|spinner|loader|avatar|badge|payment|flag|pixel|tracking|\.svg(\?|$)|\.gif(\?|$))/i;

const pictureKey = (url) => {
  try {
    const u = new URL(url);
    return `${u.hostname}${u.pathname.replace(/_(\d+x\d*|\d*x\d+|small|medium|large|grande|compact|thumb)(?=\.[a-z]+$)/i, "")}`.toLowerCase();
  } catch {
    return url;
  }
};

export function uniquePictures(urls, max = 12) {
  const seen = new Set();
  const out = [];
  for (const url of urls) {
    if (!url || NOT_A_PRODUCT_PICTURE.test(url)) continue;
    const key = pictureKey(url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(url);
    if (out.length >= max) break;
  }
  return out;
}

// Reads a size written the way shops write it, such as "W160 x D90 x H76cm" or "Width 86cm Depth 92cm".
// Only labelled measurements are trusted. The same rules as the platform's own reader.
const LABEL = "(width|wide|depth|deep|height|high|length|long|diameter|diam|dia|w|d|h|l|ø)";
const NUMBER = "(\\d{1,4}(?:[.,]\\d{1,3})?)";
const UNIT = "(mm|cm|m)?";

export function parseDimensions(input) {
  const source = String(input ?? "").replace(/×/g, "x").replace(/\s+/g, " ");
  if (source.length < 4) return null;
  const kind = (label) => {
    const l = label.toLowerCase();
    if (l === "w" || l.startsWith("wid")) return "w";
    if (l === "d" || l.startsWith("dep") || l === "deep") return "d";
    if (l === "h" || l.startsWith("hei") || l === "high") return "h";
    if (l === "l" || l.startsWith("len") || l === "long") return "l";
    return "dia";
  };
  const found = [];
  for (const m of source.matchAll(new RegExp(`(?<![a-z])${LABEL}\\s*[:.=]?\\s*${NUMBER}\\s*${UNIT}(?![a-z0-9])`, "gi"))) found.push({ label: kind(m[1]), value: Number(m[2].replace(",", ".")), unit: m[3] ? m[3].toLowerCase() : null, at: m.index, end: m.index + m[0].length });
  for (const m of source.matchAll(new RegExp(`(?<![a-z0-9.,])${NUMBER}\\s*${UNIT}\\s*${LABEL}(?![a-z])`, "gi"))) {
    if (found.some((f) => m.index < f.end && f.at < m.index + m[0].length)) continue;
    found.push({ label: kind(m[3]), value: Number(m[1].replace(",", ".")), unit: m[2] ? m[2].toLowerCase() : null, at: m.index, end: m.index + m[0].length });
  }
  found.sort((a, b) => a.at - b.at);
  const usable = found.filter((f) => !/(shipping|carton|packag\w*|box(ed)?)\s*$/i.test(source.slice(Math.max(0, f.at - 14), f.at)));
  const toMm = (value, unit) => Math.round(unit === "m" ? value * 1000 : unit === "cm" ? value * 10 : value);

  for (let i = 0; i < usable.length; i++) {
    const group = [usable[i]];
    for (let j = i + 1; j < usable.length && usable[j].at - group[group.length - 1].end <= 24; j++) {
      if (group.some((g) => g.label === usable[j].label)) break;
      group.push(usable[j]);
    }
    if (group.length < 2) continue;
    const stated = [...group].reverse().find((g) => g.unit)?.unit ?? null;
    const unit = (g) => g.unit ?? stated ?? (Math.max(...group.map((x) => x.value)) > 400 ? "mm" : "cm");
    const mm = (label) => {
      const g = group.find((x) => x.label === label);
      return g ? toMm(g.value, unit(g)) : null;
    };
    const dia = mm("dia");
    const length = mm("l");
    const sizes = { widthMm: length ?? mm("w") ?? dia, depthMm: mm("d") ?? (length != null ? mm("w") : null) ?? dia, heightMm: mm("h") };
    const values = [sizes.widthMm, sizes.depthMm, sizes.heightMm].filter((v) => v != null);
    if (values.length >= 2 && values.every((v) => v >= 30 && v <= 8000)) return sizes;
  }
  return null;
}

function labelled(source, label) {
  const found = String(source ?? "").match(new RegExp(`(?:^|[\\s.;|>])(?:${label})\\s*[:\\-]\\s*([^.;|\\n]{2,120})`, "i"));
  if (!found) return "";
  const value = found[1].split(/\s+(?:Colou?r|Materials?|Finish|Dimensions?|Size|Weight|Care|SKU|Code|Width|Depth|Height|Lead Time|Warranty)\s*:/i)[0].trim();
  return value.length >= 2 ? value : "";
}

function metaMap(pairs) {
  const map = new Map();
  for (const [key, content] of pairs ?? []) {
    const name = String(key ?? "").toLowerCase();
    if (!name || content == null) continue;
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(String(content));
  }
  return map;
}

const pathOf = (url) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
};

/**
 * @param {{ url: string, title?: string, h1?: string, jsonLd?: string[], meta?: [string, string][], microdata?: Record<string, string | string[]>, images?: { src: string, alt?: string, width?: number, height?: number }[], links?: { href: string, text?: string }[], text?: string }} raw
 *   What was collected from the page the designer has open.
 */
export function extractProduct(raw) {
  const pageUrl = raw.url;
  const nodes = productNodes(raw.jsonLd);
  // A page can describe related products too. The one whose address is this page is the page's own.
  const node = nodes.find((n) => text(n.url) && pathOf(absoluteUrl(text(n.url), pageUrl)) === pathOf(pageUrl)) ?? nodes.find((n) => text(n.name)) ?? null;
  const meta = metaMap(raw.meta);
  const first = (key) => (meta.get(key) ?? [])[0] ?? "";
  const micro = raw.microdata ?? {};
  const microText = (key) => clean(asArray(micro[key])[0] ?? "");
  const body = String(raw.text ?? "");

  const offers = node ? offersOf(node) : [];
  const offer = offers.find((o) => o.price != null || o.lowPrice != null || (o.priceSpecification && o.priceSpecification.price != null)) ?? offers[0] ?? null;
  const offerPrice = offer ? (offer.price ?? (offer.priceSpecification && offer.priceSpecification.price) ?? offer.lowPrice) : null;
  const currency = (
    (offer && (text(offer.priceCurrency) ?? (offer.priceSpecification && text(offer.priceSpecification.priceCurrency)))) ||
    first("product:price:currency") ||
    first("og:price:currency") ||
    microText("priceCurrency") ||
    ""
  )
    .toUpperCase()
    .trim();

  // The page's title is often "Product | Shop". The shop's name is dropped.
  const siteName = clean(first("og:site_name")).toLowerCase();
  const ogTitle = clean(first("og:title"))
    .split(/\s+[|\u2013\u2014]\s+|\s+-\s+/)
    .filter((part) => part && part.toLowerCase() !== siteName)[0];
  const name = clip((node && text(node.name)) || microText("name") || ogTitle || raw.h1 || raw.title, 200);

  const description = clip((node && text(node.description)) || microText("description") || first("og:description") || first("description"), 4000);
  const properties = node ? asArray(node.additionalProperty).map((p) => `${text(p && p.name) ?? ""} ${text(p && p.value) ?? ""}`).join(". ") : "";
  const sizes = parseDimensions(properties) ?? parseDimensions(description) ?? parseDimensions(body);

  const structured = [...(node ? pictures(node.image, pageUrl) : []), ...(node ? asArray(node.hasVariant).flatMap((v) => pictures(v && v.image, pageUrl)) : []), ...[...(meta.get("og:image:secure_url") ?? []), ...(meta.get("og:image") ?? [])].map((u) => absoluteUrl(u, pageUrl)), ...asArray(micro.image).map((u) => absoluteUrl(u, pageUrl))];
  // Large pictures in the page itself come after the ones the page names as the product's own.
  const onPage = (raw.images ?? [])
    .filter((i) => (i.width ?? 0) >= 300 && (i.height ?? 0) >= 300)
    .sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0))
    .map((i) => absoluteUrl(i.src, pageUrl));
  const fromData = uniquePictures(structured, MAX_IMAGES);
  const images = uniquePictures([...fromData, ...onPage], 12);

  const seen = new Set();
  const documents = [];
  for (const link of raw.links ?? []) {
    const url = absoluteUrl(link.href, pageUrl);
    if (!url || seen.has(url) || !/\.pdf$/i.test(new URL(url).pathname)) continue;
    seen.add(url);
    let file = new URL(url).pathname.split("/").pop() ?? "";
    try {
      file = decodeURIComponent(file);
    } catch {
      // Left as it is.
    }
    const label = clean(link.text);
    documents.push({ name: (label.length >= 3 ? label : file.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim() || "Specification Sheet").slice(0, 160), url });
    if (documents.length >= MAX_DOCUMENTS) break;
  }

  const availability = String((offer && offer.availability) || first("product:availability") || microText("availability") || "");
  const foreign = Boolean(currency) && currency !== "AUD";
  const rawPrice = priceText(offerPrice ?? (first("product:price:amount") || first("og:price:amount") || microText("price")));

  return {
    url: pageUrl,
    name,
    brand: clip((node && text(node.brand)) || first("product:brand") || microText("brand"), 120),
    category: clip((node && text(node.category)) || first("product:category"), 120),
    description,
    // Left empty when the page prices in another currency, so a foreign amount is never saved as dollars.
    retail: foreign ? "" : rawPrice,
    foreignPrice: foreign && rawPrice ? `${currency} ${rawPrice}` : "",
    currency: /^[A-Z]{3}$/.test(currency) ? currency : "",
    sku: clip((node && (text(node.sku) ?? text(node.mpn) ?? text(node.productID))) || (offer && text(offer.sku)) || first("product:retailer_item_id") || microText("sku"), 80),
    available: !/OutOfStock|Discontinued|SoldOut|out\s*of\s*stock/i.test(availability),
    images,
    // How many of the pictures the page itself names as the product's. Those are ticked to begin with.
    namedImages: fromData.length,
    widthMm: sizes && sizes.widthMm != null ? String(sizes.widthMm) : "",
    depthMm: sizes && sizes.depthMm != null ? String(sizes.depthMm) : "",
    heightMm: sizes && sizes.heightMm != null ? String(sizes.heightMm) : "",
    materials: clip((node && text(node.material)) || labelled(body, "Materials?|Made From|Composition"), 300),
    colour: clip((node && text(node.color)) || labelled(body, "Colou?r"), 120),
    finish: clip(labelled(body, "Finish"), 200),
    leadTime: clip(labelled(body, "Lead Time|Delivery Time|Dispatch"), 200),
    documents,
    source: node ? "Product data on the page" : first("og:title") ? "The page's preview details" : "The page's heading",
  };
}

// The fields a designer can fill from highlighted text, in the order the menus show them.
export const NOTE_FIELDS = [
  { id: "finish", label: "Finish", max: 200 },
  { id: "leadTime", label: "Lead Time", max: 200 },
  { id: "dimensions", label: "Dimensions", max: 200 },
  { id: "materials", label: "Material", max: 300 },
  { id: "sku", label: "Product Code", max: 80 },
];

// Puts highlighted text into a field of the draft. Dimensions are read into width, depth and height when
// they are labelled. Text that cannot be read as a size is kept in the description so nothing is lost.
export function applyNote(draft, fieldId, value) {
  const field = NOTE_FIELDS.find((f) => f.id === fieldId);
  const note = clean(value);
  if (!field || !note) return draft;
  if (fieldId !== "dimensions") return { ...draft, [fieldId]: note.slice(0, field.max) };
  const sizes = parseDimensions(note);
  if (!sizes) return { ...draft, description: [draft.description, `Dimensions: ${note}`].filter(Boolean).join("\n").slice(0, 4000) };
  return { ...draft, widthMm: sizes.widthMm != null ? String(sizes.widthMm) : draft.widthMm, depthMm: sizes.depthMm != null ? String(sizes.depthMm) : draft.depthMm, heightMm: sizes.heightMm != null ? String(sizes.heightMm) : draft.heightMm };
}

// The studio's own address, tidied. Only https is accepted, apart from a local machine for development.
export function normaliseBaseUrl(value) {
  try {
    const raw = String(value ?? "").trim();
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

// What is sent to the platform. Shaped to match the platform's own check (lib/validation/clipper.ts).
export function buildClipRequest(draft, choice) {
  const toItem = choice.destination === "item";
  return {
    destination: toItem ? "item" : "catalogue",
    product: {
      url: draft.url,
      name: draft.name.trim(),
      brand: draft.brand.trim(),
      category: (draft.category ?? "").trim(),
      description: draft.description.trim(),
      sku: draft.sku.trim(),
      retail: draft.retail.trim(),
      trade: (draft.trade ?? "").trim(),
      widthMm: draft.widthMm.trim(),
      depthMm: draft.depthMm.trim(),
      heightMm: draft.heightMm.trim(),
      materials: draft.materials.trim(),
      colour: draft.colour.trim(),
      finish: draft.finish.trim(),
      leadTime: draft.leadTime.trim(),
      images: (choice.images ?? []).slice(0, MAX_IMAGES),
      documents: (choice.documents ?? []).slice(0, MAX_DOCUMENTS),
      supplierId: choice.supplierId ?? "",
      newSupplierName: choice.supplierId ? "" : (choice.newSupplierName ?? "").trim(),
      projectId: toItem ? (choice.projectId ?? "") : "",
      slotId: toItem ? (choice.slotId ?? "") : "",
    },
  };
}
