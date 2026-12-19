import { ArrowUpRight, BadgeCheck, LifeBuoy, MapPin } from "lucide-react";
import { cacheLife } from "next/cache";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type FooterLink = { href: string; label: string };

/**
 * The footer under every signed in page, and under the public legal pages: two slim, balanced rows at the width of
 * the page content, so it never competes with the work above it. Help links with Contact Support on the right above;
 * the copyright and legal links with the facts about the service on the right below. Visitors who are not signed in see a sign in link in place of the help links.
 */
// The year for the copyright line. Cached so pages built ahead of time can include it.
async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

// Clients only see help written for them, so the studio's own articles are left out of their footer.
async function isClient() {
  // Loaded only for signed in pages, so the public legal pages never load the session code.
  const { getContext } = await import("@/lib/auth/session");
  return (await getContext())?.role === "client";
}

export async function AppFooter({ audience = "app", className }: { audience?: "app" | "public"; className?: string }) {
  const [year, client] = await Promise.all([currentYear(), audience === "app" ? isClient() : false]);
  // Link names here are kept different from the side menu's, so each name on a page stays unique.
  const help: { title: string; links: FooterLink[] } =
    audience === "public"
      ? { title: "Account", links: [{ href: "/sign-in", label: "Sign In" }] }
      : {
          title: "Help",
          links: [
            { href: "/help", label: "Help Centre" },
            ...(client ? [] : [{ href: "/help/getting-started", label: "Getting Started" }]),
            { href: "/help/keyboard-shortcuts", label: "Keyboard Shortcuts" },
            ...(client ? [] : [{ href: "/help/whats-new", label: "What's New" }]),
          ],
        };
  const legal: FooterLink[] = [
    { href: "/privacy", label: "Privacy Policy" },
    { href: "/terms", label: "Terms of Use" },
  ];
  const release = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);

  const link = "rounded-sm text-foreground/70 underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const dot = <span aria-hidden className="mx-2.5 size-0.5 rounded-full bg-muted-foreground/50" />;
  const row = "flex flex-wrap items-center justify-between gap-x-6 gap-y-2";
  const inline = (items: FooterLink[], label: string, lead?: ReactNode, tail?: ReactNode) => (
    <nav aria-label={label} className="min-w-0">
      <ul className="flex flex-wrap items-center gap-y-1">
        {lead ? <li className="inline-flex items-center">{lead}</li> : null}
        {items.map((l, i) => (
          <li key={l.href} className="inline-flex items-center">
            {lead || i > 0 ? dot : null}
            <Link href={l.href} className={link}>
              {l.label}
            </Link>
          </li>
        ))}
        {tail ? (
          <li className="inline-flex items-center">
            {dot}
            {tail}
          </li>
        ) : null}
      </ul>
    </nav>
  );

  return (
    <footer className={cn("grid gap-2.5 border-t border-border/80 py-4 text-xs leading-5 text-muted-foreground", className)}>
      {/* Two balanced rows: help and support above, the copyright, legal and service facts below. */}
      <div className={row}>
        {inline(help.links, `${help.title} links`)}
        {audience === "app" ? (
          <Link href="/help/support" className={cn(link, "inline-flex items-center gap-1.5 text-foreground/85")}>
            <LifeBuoy aria-hidden className="size-3.5" strokeWidth={1.7} />
            Contact Support
          </Link>
        ) : null}
      </div>
      <div className={row}>
        {inline(
          legal,
          "Legal links",
          <span>&copy; {year} Studio Anju</span>,
          <a href="https://studioanju.com.au" target="_blank" rel="noreferrer" className={cn(link, "inline-flex items-center gap-0.5")}>
            studioanju.com.au
            <ArrowUpRight aria-hidden className="size-3 opacity-70" />
          </a>,
        )}
        <ul aria-label="About this service" className="flex flex-wrap items-center gap-x-4 gap-y-1 whitespace-nowrap">
          <li className="inline-flex items-center gap-1.5">
            <BadgeCheck aria-hidden className="size-3.5 text-brand/80" strokeWidth={1.7} />
            Australian Owned
          </li>
          <li className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden className="size-3.5 text-brand/80" strokeWidth={1.7} />
            Hosted in Sydney
          </li>
          {release ? <li className="text-muted-foreground/70">Release {release}</li> : null}
        </ul>
      </div>
    </footer>
  );
}
