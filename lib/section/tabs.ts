// The tabs of a section page (Finance, Reports, Leads), kept in the page address as ?tab=. Pure, so it is unit
// tested. The first tab is the default and is left out of the address, so the plain address opens it.

/** The tab an address asks for. An old name maps to where it lives now, and anything unknown is the first tab. */
export function resolveTab<T extends string>(value: string | null | undefined, tabs: readonly T[], legacy: Record<string, T> = {}): T {
  const key = (value ?? "").trim().toLowerCase().replace(/^#/, "");
  if (legacy[key]) return legacy[key];
  return (tabs as readonly string[]).includes(key) ? (key as T) : tabs[0];
}

/**
 * The address of a tab, keeping what else is in the address (the period, say) and dropping what belongs to one
 * tab only. The first tab has no ?tab= at all.
 */
export function tabHref<T extends string>(base: string, tab: T, tabs: readonly T[], keep: Record<string, string | undefined> = {}, drop: string[] = []): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(keep)) if (value && name !== "tab" && !drop.includes(name)) query.set(name, value);
  if (tab !== tabs[0]) query.set("tab", tab);
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

/** Which of a list of section addresses a path is in: the longest one it starts with, or null. */
export function currentByPath(pathname: string, hrefs: string[]): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  let best: string | null = null;
  for (const href of hrefs) {
    const base = href.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
    if ((path === base || path.startsWith(`${base}/`)) && (!best || base.length > best.length)) best = base;
  }
  return best;
}
