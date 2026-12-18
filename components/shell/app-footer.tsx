import { cacheLife } from "next/cache";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

type Column = { title: string; links: { href: string; label: string; external?: boolean }[] };

/**
 * The footer under every signed in page, and under the public legal pages. Visitors who are not signed in see
 * a sign in link in place of the help links.
 */
// The year for the copyright line. Cached so pages built ahead of time can include it.
async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export async function AppFooter({ audience = "app", className }: { audience?: "app" | "public"; className?: string }) {
  const year = await currentYear();
  // Link names here are kept different from the side menu's, so each name on a page stays unique.
  const columns: Column[] = [
    audience === "public"
      ? { title: "Account", links: [{ href: "/sign-in", label: "Sign In" }] }
      : {
          title: "Help",
          links: [
            { href: "/help", label: "Help Centre" },
            { href: "/help/getting-started", label: "Getting Started Guide" },
            { href: "/help/support", label: "Send a Support Request" },
          ],
        },
    {
      title: "Legal",
      links: [
        { href: "/privacy", label: "Privacy Policy" },
        { href: "/terms", label: "Terms of Use" },
      ],
    },
    { title: "Studio", links: [{ href: "https://studioanju.com.au", label: "studioanju.com.au", external: true }] },
  ];
  const release = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);
  const linkClass = "inline-flex min-h-7 items-center text-[13.5px] text-foreground/70 transition-colors hover:text-foreground pointer-coarse:min-h-11";

  return (
    <footer className={cn("rounded-2xl bg-card/70 px-6 pb-6 pt-8 ring-1 ring-foreground/[0.06] sm:px-8", className)}>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
        <div className="max-w-xs">
          <Logo className="h-6" />
          <p className="mt-3 text-[13.5px] leading-relaxed text-muted-foreground">Interior design, from first brief to final delivery. Brisbane, Australia.</p>
          {audience === "app" ? (
            <Link href="/help/support" className="mt-4 inline-flex h-9 items-center rounded-full px-4 text-[13px] font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:bg-card hover:ring-foreground/30 pointer-coarse:h-11">
              Contact Support
            </Link>
          ) : null}
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={`${col.title} links`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{col.title}</p>
            <ul className="mt-2.5 grid gap-0.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  {l.external ? (
                    <a href={l.href} target="_blank" rel="noreferrer" className={linkClass}>
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href} className={linkClass}>
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border/70 pt-5 text-xs text-muted-foreground">
        <p>&copy; {year} Studio Anju. All rights reserved.</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>Australian owned</span>
          <span aria-hidden className="text-foreground/20">/</span>
          <span>Data hosted in Sydney</span>
          {release ? (
            <>
              <span aria-hidden className="text-foreground/20">/</span>
              <span>Release {release}</span>
            </>
          ) : null}
        </p>
      </div>
    </footer>
  );
}
