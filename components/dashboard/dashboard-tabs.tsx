"use client";

import { CalendarCheck, FolderOpen, Landmark, LayoutGrid, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { stepView, viewHref, type DashboardView } from "@/lib/dashboard/sections";
import { cn } from "@/lib/utils";

const icons: Record<DashboardView, LucideIcon> = { today: CalendarCheck, projects: FolderOpen, money: Landmark, studio: LayoutGrid };

export type DashboardTab = { view: DashboardView; label: string; note: string | null };

/**
 * The dashboard's sections as tabs across the top. Every section is already on the page, so switching is instant;
 * the address follows (?view=projects) so a section can be bookmarked or shared. The arrow keys move between tabs,
 * Home and End jump to the ends. On a phone the row scrolls sideways, with faded edges where more tabs are hidden.
 */
export function DashboardTabs({ tabs, initial, panels }: { tabs: DashboardTab[]; initial: DashboardView; panels: Partial<Record<DashboardView, ReactNode>> }) {
  const views = tabs.map((t) => t.view);
  // Follows the address when another link on the page opens a different section.
  const [state, setState] = useState({ initial, active: initial });
  if (state.initial !== initial) setState({ initial, active: initial });
  const active = state.active;
  const refs = useRef(new Map<DashboardView, HTMLButtonElement>());

  const open = useCallback((view: DashboardView, focus = false) => {
    setState((s) => ({ ...s, active: view }));
    // Keep anything else in the address, and swap only the section.
    const url = new URL(window.location.href);
    const target = new URL(viewHref(view), url.origin);
    url.searchParams.delete("view");
    for (const [key, value] of target.searchParams) url.searchParams.set(key, value);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    if (focus) refs.current.get(view)?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = stepView(active, event.key, views);
    if (!next) return;
    event.preventDefault();
    open(next, true);
  };

  // The edges fade where more tabs are hidden, so it is plain the row scrolls.
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const measure = () => setEdges({ left: box.scrollLeft > 2, right: box.scrollLeft + box.clientWidth < box.scrollWidth - 2 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    box.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", measure);
    };
  }, []);
  // Keep the open tab in view on a narrow screen, without moving the page.
  useEffect(() => {
    const box = scroller.current;
    const el = refs.current.get(active);
    if (!box || !el) return;
    if (el.offsetLeft < box.scrollLeft || el.offsetLeft + el.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollTo({ left: Math.max(0, el.offsetLeft - 16) });
  }, [active]);
  const mask = edges.left && edges.right ? "linear-gradient(to right, transparent, #000 2rem, #000 calc(100% - 2rem), transparent)" : edges.left ? "linear-gradient(to right, transparent, #000 2rem)" : edges.right ? "linear-gradient(to right, #000 calc(100% - 2rem), transparent)" : undefined;

  return (
    <>
      <div className="mb-7 border-b border-border/70" data-guide="dashboard.tabs">
        <div ref={scroller} className="-mb-px overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ maskImage: mask, WebkitMaskImage: mask }}>
          <div role="tablist" aria-label="Dashboard sections" className="flex w-max min-w-full items-stretch gap-1 sm:gap-2">
            {tabs.map((tab) => {
              const Icon = icons[tab.view];
              const selected = tab.view === active;
              return (
                <button
                  key={tab.view}
                  ref={(el) => {
                    if (el) refs.current.set(tab.view, el);
                    else refs.current.delete(tab.view);
                  }}
                  type="button"
                  role="tab"
                  id={`dashboard-tab-${tab.view}`}
                  aria-selected={selected}
                  aria-controls={`dashboard-panel-${tab.view}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => open(tab.view)}
                  onKeyDown={onKeyDown}
                  className={cn(
                    "group inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 pb-3 pt-2 text-[15px] whitespace-nowrap transition-colors outline-none focus-visible:rounded-t-md focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-4",
                    selected ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.7} />
                  {tab.label}
                  {tab.note ? <span className="text-[13px] font-normal text-clay">{tab.note}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {tabs.map((tab) => (
        <div key={tab.view} role="tabpanel" id={`dashboard-panel-${tab.view}`} aria-labelledby={`dashboard-tab-${tab.view}`} hidden={tab.view !== active}>
          {panels[tab.view]}
        </div>
      ))}
    </>
  );
}
