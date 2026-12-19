import type { Metadata } from "next";

// Everything the browser tab, a search result or a shared link says about Studio Anju starts here.
// docs/reference/metadata.md lists every route and what it ends up with.

export const SITE_NAME = "Studio Anju";
export const SITE_TAGLINE = "The Interior Design Studio Platform";
export const SITE_TITLE = `${SITE_NAME}: ${SITE_TAGLINE}`;
export const SITE_DESCRIPTION = "Studio Anju is where an interior design studio and its clients work together. Briefs, selections, presentations, approvals, ordering and invoices for every project, in one place.";
export const TITLE_TEMPLATE = `%s | ${SITE_NAME}`;

/** The address pages and share pictures are published under. Production is always the app's own address. */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const preview = env.VERCEL_BRANCH_URL ?? env.VERCEL_URL;
  if (env.VERCEL_ENV === "preview" && preview) return `https://${preview}`;
  if (env.NODE_ENV === "development") return `http://localhost:${env.PORT ?? "3000"}`;
  return `https://app.${env.NEXT_PUBLIC_ROOT_DOMAIN ?? "studioanju.com.au"}`;
}

/** The one picture every shared link shows. Made by scripts/build-share-image.mjs. */
export const SHARE_IMAGE = { url: "/brand/studio-anju-share.png", width: 1200, height: 630, type: "image/png", alt: `The Studio Anju wordmark on a warm dark background, with the line ${SITE_TAGLINE}.` };

// What a shared link shows unless a public page says otherwise. Nothing here comes from a studio's own records.
export const SHARE_DEFAULTS = {
  openGraph: { siteName: SITE_NAME, locale: "en_AU", type: "website", title: SITE_TITLE, description: SITE_DESCRIPTION, images: [SHARE_IMAGE] },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION, images: [SHARE_IMAGE] },
} satisfies Pick<Metadata, "openGraph" | "twitter">;

/** Kept out of search engines. Used for everything behind sign in and for every page opened from a private link. */
export const NO_INDEX = { index: false, follow: false } satisfies Metadata["robots"];

/** A page anyone may read, such as the privacy policy. Its shared link carries its own title and description. */
export function publicPage({ title, description, path, index = true }: { title: string; description: string; path: string; index?: boolean }): Metadata {
  const shared = { title: `${title} | ${SITE_NAME}`, description };
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: index ? { index: true, follow: true } : NO_INDEX,
    openGraph: { ...SHARE_DEFAULTS.openGraph, ...shared, url: path },
    twitter: { ...SHARE_DEFAULTS.twitter, ...shared },
  };
}

/**
 * A page opened from a private link, such as a document to sign or a presentation. The title is the same for
 * everyone and the shared link shows only the platform, so a name, an address or an amount can never leak
 * into a link preview. The address of the page is not passed on to other sites either.
 */
export function privateLinkPage(title: string, extra: Metadata = {}): Metadata {
  return { title, robots: NO_INDEX, referrer: "no-referrer", ...SHARE_DEFAULTS, ...extra };
}

/** A name someone typed, made safe for a tab title: one line, a sensible length, and never empty. */
export function nameForTitle(name: string | null | undefined, fallback: string): string {
  const text = (name ?? "").replace(/\s+/g, " ").replace(/%s/g, "% s").trim();
  if (!text) return fallback;
  return text.length > 70 ? `${text.slice(0, 69).trimEnd()}…` : text;
}

/** The title template for the pages of one project: "Project Name: Selections | Studio Anju". */
export function projectTitles(projectName: string): Metadata {
  const name = nameForTitle(projectName, "Project");
  return { title: { default: name, template: `${name}: ${TITLE_TEMPLATE}` } };
}

/** A help article's tab title. */
export function helpTitle(title: string | null | undefined): string {
  return nameForTitle((title ?? "").replace(/\bAI\s+/g, ""), "Help Centre");
}
