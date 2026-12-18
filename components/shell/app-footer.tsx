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

  return (
    <footer className={cn("border-t border-border/70 pt-10 pb-10 text-sm", className)}>
      <div className="grid gap-10 md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
        <div className="max-w-xs">
          <Logo className="h-6" />
          <p className="mt-4 leading-relaxed text-muted-foreground">Interior design, from first brief to final delivery. Brisbane, Australia.</p>
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={`${col.title} links`}>
            <p className="eyebrow">{col.title}</p>
            <ul className="mt-3 grid gap-1">
              {col.links.map((l) => (
                <li key={l.href}>
                  {l.external ? (
                    <a href={l.href} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center text-foreground/75 transition-colors hover:text-foreground pointer-coarse:min-h-11">
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href} className="inline-flex min-h-8 items-center text-foreground/75 transition-colors hover:text-foreground pointer-coarse:min-h-11">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border/70 pt-6 text-xs text-muted-foreground">
        <p>&copy; {year} Studio Anju. All rights reserved.</p>
        <p>Australian owned. Project data is stored in Sydney.</p>
      </div>
    </footer>
  );
}
