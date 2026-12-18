import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export type Crumb = { label: string; href?: string };

/**
 * Where this page sits, as a trail of links: Projects, then the project, then this page. The last step is usually
 * the page itself and is not a link. Give the last step an href when the page is further in, such as a project's
 * tab, so the trail still leads back up.
 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={cn("rise mb-6 text-sm", className)}>
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted-foreground">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
              {item.href ? (
                <Link href={item.href} className="max-w-[16rem] truncate rounded-md px-1 py-0.5 transition-colors hover:bg-muted hover:text-foreground pointer-coarse:py-3">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={cn("max-w-[20rem] truncate px-1", last && "font-medium text-foreground")}>
                  {item.label}
                </span>
              )}
              {last ? null : <ChevronRight aria-hidden className="size-3.5 shrink-0 text-foreground/30" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
