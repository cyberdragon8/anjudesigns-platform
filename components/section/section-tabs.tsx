"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { currentByPath } from "@/lib/section/tabs";
import { cn } from "@/lib/utils";

// One tab bar for a section page: Finance, Reports, Leads, Settings. Every item looks the same, with an icon, and
// the current one is underlined. Each tab is a plain link, so tabs work before any script has loaded and every
// tab has its own address. On a narrow screen the bar scrolls sideways, with soft edges showing there is more.

export type SectionTab = {
  key: string;
  label: string;
  href: string;
  /** A Lucide icon element, such as <Scale />. It is sized and hidden from screen readers here. */
  icon?: ReactNode;
  /** A short word after the label, such as a clay "To Do" on a setup step not yet done. */
  marker?: { text: string; tone?: "clay" | "good" };
  /** A quiet number after the label, such as how many leads are in a stage. */
  count?: number;
  /** A small heading shown before the first tab of each group, for long bars such as Settings. */
  group?: string;
  /** Moves to another page rather than swapping the tab in place, so the page scrolls to the top. */
  page?: boolean;
};

export function SectionTabs({ label, items, current, sticky = true, className }: { label: string; items: SectionTab[]; current?: string; sticky?: boolean; className?: string }) {
  const pathname = usePathname();
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  // Without a current key, the tab whose address the page is under is current: /settings/team/123 is Team.
  const byPath = current === undefined ? currentByPath(pathname, items.map((i) => i.href)) : null;
  const isCurrent = (item: SectionTab) => (current !== undefined ? item.key === current : byPath !== null && item.href.split(/[?#]/)[0].replace(/\/+$/, "") === byPath);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setEdges({ start: el.scrollLeft > 2, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    el.querySelector<HTMLElement>("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);

  const fade = edges.start && edges.end ? "[mask-image:linear-gradient(to_right,transparent,black_3rem,black_calc(100%_-_3rem),transparent)]" : edges.start ? "[mask-image:linear-gradient(to_right,transparent,black_3rem)]" : edges.end ? "[mask-image:linear-gradient(to_left,transparent,black_3rem)]" : "";

  return (
    <nav aria-label={label} className={cn(sticky && "sticky top-[3.75rem] z-20 lg:top-0", "-mx-1 border-b border-border/80 bg-background/90 px-1 backdrop-blur-md print:hidden", className)}>
      <div ref={scroller} className={cn("overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", fade)}>
        <ul className="flex w-max items-stretch gap-1">
          {items.map((tab, i) => {
            const active = isCurrent(tab);
            const groupStart = tab.group && tab.group !== items[i - 1]?.group;
            return (
              <Fragment key={tab.key}>
                {groupStart ? (
                  <li aria-hidden className={cn("flex items-center pr-1 text-xs font-medium text-muted-foreground/80", i > 0 && "ml-3 border-l border-border/80 pl-4")}>
                    {tab.group}
                  </li>
                ) : null}
                <li className="flex">
                  <Link
                    href={tab.href}
                    scroll={tab.page ? undefined : false}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-[14px] font-medium whitespace-nowrap transition-colors",
                      "after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full",
                      "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
                      "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.7]",
                      active ? "text-foreground after:bg-foreground" : "text-muted-foreground after:bg-transparent hover:text-foreground",
                    )}
                  >
                    {tab.icon ? <span aria-hidden className="contents">{tab.icon}</span> : null}
                    {tab.label}
                    {tab.marker ? <span className={cn("text-xs font-medium", tab.marker.tone === "good" ? "text-[var(--success)]" : tab.marker.tone === "clay" ? "text-clay" : "text-muted-foreground")}>{tab.marker.text}</span> : null}
                    {tab.count !== undefined ? <span className="text-[13px] font-normal text-muted-foreground tabular-nums lining-nums">{tab.count}</span> : null}
                  </Link>
                </li>
              </Fragment>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
