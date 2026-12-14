// Reads a web page's HTML and finds the images and text worth offering as inspiration. Pure functions, no network.

export type PagePreview = { title: string; description: string; images: string[] };

const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", mdash: ", ", ndash: ", ", hellip: "...", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' };

// Turns HTML entities back into plain characters. Long dashes become commas to match how the app writes.
export const decode = (value: string) =>
  value
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (match, name) => named[name.toLowerCase()] ?? match)
    .replace(/\s*[\u2013\u2014]\s*/g, ", ")
    .replace(/\s+,/g, ",")
    .replace(/\s+/g, " ")
    .trim();

function attr(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match ? decode(match[1] ?? match[2] ?? match[3] ?? "") : null;
}

function meta(html: string, keys: string[]): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, "property") ?? attr(tag, "name") ?? "").toLowerCase();
    if (keys.includes(key)) {
      const content = attr(tag, "content");
      if (content) return content;
    }
  }
  return null;
}

const junk = /(logo|icon|sprite|avatar|pixel|tracking|spacer|badge|favicon|placeholder|loading|blank)/i;

function largestFromSrcset(srcset: string): string | null {
  const candidates = srcset
    .split(",")
    .map((part) => part.trim().split(/\s+/))
    .filter((p) => p[0])
    .map(([url, size]) => ({ url, weight: Number.parseFloat(size ?? "1") || 1 }));
  candidates.sort((a, b) => b.weight - a.weight);
  return candidates[0]?.url ?? null;
}

export function extractPagePreview(html: string, pageUrl: string, limit = 12): PagePreview {
  const absolute = (value: string | null) => {
    if (!value || value.startsWith("data:")) return null;
    try {
      const url = new URL(value, pageUrl);
      return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
    } catch {
      return null;
    }
  };

  const images: string[] = [];
  const add = (value: string | null) => {
    const url = absolute(value);
    if (!url || images.includes(url)) return;
    const path = new URL(url).pathname.toLowerCase();
    if (path.endsWith(".svg") || path.endsWith(".ico") || junk.test(path)) return;
    images.push(url);
  };

  // The page's own choice of lead image comes first.
  add(meta(html, ["og:image", "og:image:secure_url", "og:image:url"]));
  add(meta(html, ["twitter:image", "twitter:image:src"]));

  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    const width = Number(attr(tag, "width"));
    const height = Number(attr(tag, "height"));
    if ((width && width < 200) || (height && height < 200)) continue;
    const srcset = attr(tag, "srcset") ?? attr(tag, "data-srcset");
    add((srcset && largestFromSrcset(srcset)) || attr(tag, "data-src") || attr(tag, "data-lazy-src") || attr(tag, "src"));
    if (images.length >= limit) break;
  }

  const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  return {
    title: (meta(html, ["og:title", "twitter:title"]) ?? (titleTag ? decode(titleTag) : "")).slice(0, 200),
    description: (meta(html, ["og:description", "description", "twitter:description"]) ?? "").slice(0, 500),
    images: images.slice(0, limit),
  };
}
