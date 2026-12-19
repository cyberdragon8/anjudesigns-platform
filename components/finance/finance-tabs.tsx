"use client";

import { ArrowDownToLine, ArrowUpFromLine, BellRing, LayoutDashboard, Percent, Receipt, Scale, TrendingUp, Waves, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { financeTabHref, financeTabs, tabFromHash, type FinanceTab, type FinanceTabKey } from "@/lib/finance/tabs";
import { cn } from "@/lib/utils";

// One tab bar for Finance, Cash Flow and Reminders. Every item looks the same and the current one is underlined.
// On a narrow screen the bar scrolls sideways, with soft edges showing there is more either way.

const icons: Record<FinanceTabKey, LucideIcon> = {
  overview: LayoutDashboard,
  "profit-and-loss": Scale,
  margin: Percent,
  gst: Receipt,
  "money-in": ArrowDownToLine,
  "money-out": ArrowUpFromLine,
  trend: TrendingUp,
  "cash-flow": Waves,
  reminders: BellRing,
};

export function FinanceTabs({ current, keep = {}, sticky = true, className }: { current: FinanceTabKey; keep?: Record<string, string>; sticky?: boolean; className?: string }) {
  const router = useRouter();
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  // Older links point at a section by its anchor, such as /finance#owed. Those sections are tabs now.
  useEffect(() => {
    if (current !== "overview" || !window.location.hash) return;
    const to = tabFromHash(window.location.hash);
    if (to && to.tab !== "overview") router.replace(financeTabHref(to.tab, keep, to.view), { scroll: false });
  }, [current, keep, router]);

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
    <nav aria-label="Finance" className={cn(sticky && "sticky top-[3.75rem] z-20 lg:top-0", "-mx-1 border-b border-border/80 bg-background/90 px-1 backdrop-blur-md print:hidden", className)}>
      <div ref={scroller} className={cn("overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", fade)}>
        <ul className="flex w-max items-stretch gap-1">
          {financeTabs.map((tab) => {
            const Icon = icons[tab.key];
            const active = tab.key === current;
            const href = tab.href ?? financeTabHref(tab.key as FinanceTab, keep);
            return (
              <li key={tab.key} className="flex">
                <Link
                  href={href}
                  scroll={tab.href ? undefined : false}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-[14px] font-medium whitespace-nowrap transition-colors",
                    "after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full",
                    "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
                    active ? "text-foreground after:bg-foreground" : "text-muted-foreground after:bg-transparent hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-4" strokeWidth={1.7} />
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
