// Matches a product page to a supplier already in the studio by the site it is on. Pure.

export function siteOf(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const raw = value.trim();
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

// The same site, or a part of it such as shop.example.com for example.com. A bare ending like com.au never matches.
const sameSite = (a: string, b: string) => a === b || (b.split(".").length >= 2 && a.endsWith(`.${b}`) && !/^(com|net|org|co)\.[a-z]{2}$/.test(b)) || (a.split(".").length >= 2 && b.endsWith(`.${a}`) && !/^(com|net|org|co)\.[a-z]{2}$/.test(a));

export function matchSupplierByDomain<T extends { website: string | null }>(suppliers: T[], pageUrl: string): T | null {
  const site = siteOf(pageUrl);
  if (!site) return null;
  const exact = suppliers.find((s) => siteOf(s.website) === site);
  if (exact) return exact;
  return suppliers.find((s) => {
    const theirs = siteOf(s.website);
    return theirs ? sameSite(site, theirs) : false;
  }) ?? null;
}

// A name to suggest for a new supplier, taken from the site's address: "maker-and-co.com.au" gives "Maker And Co".
export function supplierNameFromSite(pageUrl: string): string {
  const site = siteOf(pageUrl) ?? "";
  const label = site.replace(/\.(com|net|org|co|shop|store|studio|design)(\.[a-z]{2})?$|\.[a-z]{2,}$/i, "").split(".").pop() ?? "";
  return label
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ")
    .slice(0, 120);
}

// The id a clipped product is saved under, so clipping the same page twice finds the first one.
export function clipExternalId(pageUrl: string): string {
  const url = new URL(pageUrl);
  return `link:${url.hostname.toLowerCase().replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}`.slice(0, 300);
}
