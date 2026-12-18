import { ArrowUpRight } from "lucide-react";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

type FooterLink = { href: string; label: string };

/**
 * The footer under every signed in page, and under the public legal pages. A quiet hairline footer at the width of
 * the page content: the studio and the help links on top, then the legal links and the facts about the service.
 * Visitors who are not signed in see a sign in link in place of the help links.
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
  const facts = ["Australian Owned", "Data Hosted in Sydney", ...(release ? [`Release ${release}`] : [])];

  const helpLink = "inline-flex min-h-7 items-center text-[13.5px] text-foreground/75 transition-colors hover:text-foreground pointer-coarse:min-h-11";
  const smallLink = "inline-flex min-h-6 items-center gap-0.5 transition-colors hover:text-foreground pointer-coarse:min-h-11";

  return (
    <footer className={cn("border-t border-border/80 text-muted-foreground", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5 pt-7">
        <div className="min-w-0 max-w-sm">
          <Logo className="h-[18px]" />
          <p className="mt-2.5 text-[13px] leading-relaxed">Interior design, from first brief to final delivery. Brisbane, Australia.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
          <nav aria-label={`${help.title} links`}>
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
              {help.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={helpLink}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {audience === "app" ? (
            <Link
              href="/help/support"
              className="inline-flex h-8 items-center rounded-full px-3.5 text-[13px] font-medium text-foreground ring-1 ring-inset ring-foreground/15 transition-colors hover:bg-card hover:ring-foreground/30 pointer-coarse:h-11"
            >
              Contact Support
            </Link>
          ) : null}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-border/60 py-4 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <p>&copy; {year} Studio Anju. All rights reserved.</p>
          <nav aria-label="Legal links">
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {legal.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={smallLink}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <a href="https://studioanju.com.au" target="_blank" rel="noreferrer" className={smallLink}>
            studioanju.com.au
            <ArrowUpRight aria-hidden className="size-3" />
          </a>
        </div>
        <ul aria-label="About this service" className="flex flex-wrap items-center gap-y-1 [&>li+li]:ml-3 [&>li+li]:border-l [&>li+li]:border-border [&>li+li]:pl-3">
          {facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
