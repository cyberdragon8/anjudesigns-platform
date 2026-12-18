import { ArrowUpRight } from "lucide-react";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

type FooterLink = { href: string; label: string };

/**
 * The footer under every signed in page, and under the public legal pages. A quiet hairline footer at the width of
 * the page content. The studio sits on the left; on the right the links are in two labelled rows, help then legal,
 * that start at the same point and share their lines with the logo and the tagline. A small last line carries the
 * copyright and the facts about the service. Visitors who are not signed in see a sign in link in place of the help links.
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
  const facts = ["Australian Owned", "Data Hosted in Sydney"];

  const row = "flex min-h-8 items-center pointer-coarse:min-h-11";
  const caption = "text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground lg:min-w-12";
  const links = "grid grid-cols-2 gap-x-6 sm:flex sm:flex-wrap sm:items-center";
  const link = "inline-flex min-h-8 items-center gap-1 text-[13.5px] text-foreground/80 underline-offset-4 transition-colors hover:text-foreground hover:underline pointer-coarse:min-h-11";

  return (
    <footer className={cn("border-t border-border/80 text-muted-foreground", className)}>
      {/* Two rows on one grid: the logo sits on the line of the help links, the tagline on the line of the legal links. */}
      <div className="grid gap-x-12 gap-y-3 pt-4 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 lg:flex-col lg:flex-nowrap lg:items-start lg:justify-start lg:gap-y-1">
          <div className={row}>
            <Logo className="h-[18px]" />
          </div>
          <p className={cn(row, "text-[13px]")}>From first brief to final delivery.</p>
        </div>

        <div className="grid items-center gap-x-5 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
          <p aria-hidden className={caption}>
            {help.title}
          </p>
          <nav aria-label={`${help.title} links`} className="min-w-0">
            <ul className={links}>
              {help.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={link}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {audience === "app" ? (
            <Link
              href="/help/support"
              className="inline-flex h-8 items-center justify-self-start rounded-full px-3.5 text-[13px] font-medium text-foreground ring-1 ring-inset ring-foreground/15 transition-colors hover:bg-card hover:ring-foreground/30 max-sm:order-last max-sm:mt-2 sm:justify-self-end lg:ml-3 pointer-coarse:h-11 pointer-coarse:px-4"
            >
              Contact Support
            </Link>
          ) : (
            <span className="hidden sm:block" />
          )}

          <p aria-hidden className={caption}>
            Legal
          </p>
          <div className="min-w-0 sm:col-span-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6">
            <nav aria-label="Legal links">
              <ul className={links}>
                {legal.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={link}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <a href="https://studioanju.com.au" target="_blank" rel="noreferrer" className={link}>
              studioanju.com.au
              <ArrowUpRight aria-hidden className="size-3.5 opacity-70" />
            </a>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-1 border-t border-border/60 py-3 text-xs leading-5">
        <p>&copy; {year} Studio Anju. All rights reserved.</p>
        <ul aria-label="About this service" className="flex flex-wrap items-center gap-y-1 [&>li+li]:ml-3 [&>li+li]:border-l [&>li+li]:border-border [&>li+li]:pl-3">
          {facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
          {release ? <li className="text-muted-foreground/90">Release {release}</li> : null}
        </ul>
      </div>
    </footer>
  );
}
