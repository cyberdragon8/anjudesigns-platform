import { ArrowUpRight, BadgeCheck, LifeBuoy, MapPin } from "lucide-react";
import { cacheLife } from "next/cache";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

type FooterLink = { href: string; label: string };

/**
 * The footer under every signed in page, and under the public legal pages, at the width of the page content. The
 * studio, its line and Contact Support on the left; help and legal links in two short columns under small headings
 * with a clay rule, matching the studio website. A last line carries the copyright and the facts about the service. Visitors who are not signed in see a sign in link in place of the help links.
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

  const caption = "flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";
  const rule = <span aria-hidden className="h-px w-5 bg-brand" />;
  const link =
    "inline-flex min-h-7 items-center gap-1 text-[13px] text-foreground/75 underline-offset-4 transition-colors hover:text-foreground hover:underline pointer-coarse:min-h-11";

  const group = (title: string, label: string, items: FooterLink[], extra?: ReactNode) => (
    <nav aria-label={label} className="min-w-0">
      <p aria-hidden className={caption}>
        {rule}
        {title}
      </p>
      <ul className="mt-2.5 grid gap-0.5">
        {items.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className={link}>
              {l.label}
            </Link>
          </li>
        ))}
        {extra}
      </ul>
    </nav>
  );

  return (
    <footer className={cn("border-t border-border/80 text-muted-foreground", className)}>
      <div className="grid grid-cols-2 gap-x-10 gap-y-8 pt-8 pb-6 lg:grid-cols-12">
        {/* The studio, its line, and the way to reach a person. */}
        <div className="col-span-2 lg:col-span-5">
          <Logo className="h-5" />
          <p className="mt-2 max-w-xs text-[13px] leading-relaxed">From first brief to final delivery.</p>
          {audience === "app" ? (
            <Link
              href="/help/support"
              className="group mt-4 inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-[13px] font-medium text-foreground ring-1 ring-inset ring-foreground/15 transition-colors hover:bg-card hover:ring-foreground/30 pointer-coarse:h-11 pointer-coarse:px-4"
            >
              <LifeBuoy aria-hidden className="size-4 text-muted-foreground transition-colors group-hover:text-brand" strokeWidth={1.7} />
              Contact Support
            </Link>
          ) : null}
        </div>

        <div className="lg:col-span-3 lg:col-start-7">{group(help.title, `${help.title} links`, help.links)}</div>
        <div className="lg:col-span-3">
          {group(
            "Legal",
            "Legal links",
            legal,
            <li>
              <a href="https://studioanju.com.au" target="_blank" rel="noreferrer" className={link}>
                studioanju.com.au
                <ArrowUpRight aria-hidden className="size-3.5 opacity-70" />
              </a>
            </li>,
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-border/60 py-3.5 text-xs leading-5">
        <p>&copy; {year} Studio Anju. All rights reserved.</p>
        <ul aria-label="About this service" className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <li className="inline-flex items-center gap-1.5">
            <BadgeCheck aria-hidden className="size-3.5 text-brand/80" strokeWidth={1.7} />
            Australian Owned
          </li>
          <li className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden className="size-3.5 text-brand/80" strokeWidth={1.7} />
            Data Hosted in Sydney
          </li>
          {release ? <li className="text-muted-foreground/80">Release {release}</li> : null}
        </ul>
      </div>
    </footer>
  );
}
