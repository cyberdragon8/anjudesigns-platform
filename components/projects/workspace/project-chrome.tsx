"use client";

import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * One tab of a project. `match` lists the first part of the address after the project that belongs to the tab,
 * with "" for the project's own page. A count is shown as a small number, and read out with its words.
 */
export type ProjectTab = { key: string; label: string; href: string; match: string[]; count?: number; countText?: string; tone?: "brand" };

// The part of the address after the project, such as "renders", or "" on the project's own page.
function useSection(base: string): string {
  const pathname = usePathname() ?? "";
  if (!pathname.startsWith(base)) return "";
  return pathname.slice(base.length).split("/").filter(Boolean)[0] ?? "";
}

/** Projects, then the project. The project name links back to its overview from every other tab. */
export function ProjectCrumbs({ base, name }: { base: string; name: string }) {
  const onOverview = useSection(base) === "";
  return <Breadcrumbs className="mb-4" items={[{ label: "Projects", href: "/projects" }, { label: name, href: onOverview ? undefined : base }]} />;
}

/**
 * The project name. On the overview it is the page's main heading. On the other tabs each page has its own main
 * heading, such as Selections, so the name is shown the same way but is not a heading.
 */
export function ProjectTitle({ base, name }: { base: string; name: string }) {
  const Tag = useSection(base) === "" ? "h1" : "p";
  return <Tag className="min-w-0 break-words font-heading text-[1.75rem] font-normal leading-[1.1] tracking-[-0.015em] sm:text-[2.25rem]">{name}</Tag>;
}

/** Shows its children on the project overview only. */
export function OnOverview({ base, children }: { base: string; children: ReactNode }) {
  return useSection(base) === "" ? <>{children}</> : null;
}

function Count({ tab, value }: { tab: ProjectTab; value: number }) {
  if (!value) return null;
  return (
    <>
      <span aria-hidden className={cn("inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold leading-5", tab.tone === "brand" ? "bg-brand/12 text-brand" : "bg-foreground/[0.07] text-foreground/70")}>
        {value > 99 ? "99+" : value}
      </span>
      {tab.countText ? <span className="sr-only">, {tab.countText}</span> : null}
    </>
  );
}

/**
 * The bar of tabs under a project's header. It stays at the top of the screen while scrolling, and keeps the less
 * used parts in a More menu. When the tabs are wider than the screen they scroll sideways, with the current tab kept
 * in view. A soft edge shows there are more, and with a mouse the edge is a button that scrolls along.
 */
export function ProjectTabs({ base, tabs, more }: { base: string; tabs: ProjectTab[]; more: ProjectTab[] }) {
  const section = useSection(base);
  const pathname = usePathname();
  const scroller = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  // Opening the Messages tab marks the messages read, so the number goes once it has been opened, until more arrive.
  const unread = tabs.find((t) => t.key === "messages")?.count ?? 0;
  const [seenUnread, setSeenUnread] = useState(0);
  if (section === "messages" && unread && seenUnread !== unread) setSeenUnread(unread);
  const countFor = (tab: ProjectTab) => (tab.key === "messages" && (section === "messages" || seenUnread === unread) ? 0 : (tab.count ?? 0));

  const isActive = (tab: ProjectTab) => tab.match.includes(section);
  const moreActive = more.some(isActive);
  // The tab for this exact page is the current page. On a page further in, such as one render, its tab is the current section.
  const current = (tab: ProjectTab) => (!isActive(tab) ? undefined : pathname === tab.href ? ("page" as const) : ("true" as const));

  // Which ends have tabs hidden past them, for the soft edges.
  const [edges, setEdges] = useState({ start: false, end: false });
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const update = () => setEdges({ start: box.scrollLeft > 2, end: box.scrollLeft + box.clientWidth < box.scrollWidth - 2 });
    update();
    box.addEventListener("scroll", update, { passive: true });
    // The box changes size with the window, and the row of tabs when a count comes or goes.
    const watcher = new ResizeObserver(update);
    watcher.observe(box);
    if (box.firstElementChild) watcher.observe(box.firstElementChild);
    return () => {
      box.removeEventListener("scroll", update);
      watcher.disconnect();
    };
  }, []);
  const nudge = (direction: 1 | -1) => scroller.current?.scrollBy({ left: direction * scroller.current.clientWidth * 0.6, behavior: "smooth" });

  // Bring the current tab into view when it is off to the side, without moving the page up or down.
  useEffect(() => {
    const box = scroller.current;
    const tab = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box || !tab) return;
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < box.scrollLeft || right > box.scrollLeft + box.clientWidth) box.scrollTo({ left: Math.max(0, left - (box.clientWidth - tab.offsetWidth) / 2) });
  }, [section]);

  // Moving between tabs must not make the bar jump. The links do not scroll the page; here, when the bar is
  // pinned to the top, the page is put where the bar first pins, so the new tab starts from its beginning
  // with the bar exactly where it was. When the header is still in view nothing moves at all.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    const nav = bar.current;
    const mark = nav?.previousElementSibling as HTMLElement | null;
    if (!nav || !mark) return;
    const pinAt = Number.parseFloat(getComputedStyle(nav).top) || 0;
    const pinnedFrom = mark.getBoundingClientRect().bottom + window.scrollY - pinAt + Number.parseFloat(getComputedStyle(nav).marginTop || "0");
    if (window.scrollY > pinnedFrom) window.scrollTo({ top: pinnedFrom, behavior: "instant" });
  }, [pathname]);

  const tabClass = (active: boolean) =>
    cn(
      "relative inline-flex h-12 items-center gap-1.5 rounded-md px-3 text-sm whitespace-nowrap transition-colors pointer-fine:h-11",
      "after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full after:transition-colors",
      active ? "font-medium text-foreground after:bg-foreground" : "text-muted-foreground after:bg-transparent hover:text-foreground hover:after:bg-foreground/20",
    );

  return (
    <nav
      ref={bar}
      aria-label="Project sections"
      className="sticky top-(--tabs-top) z-20 -mx-5 mb-8 mt-6 border-b border-border/80 bg-background/90 px-5 backdrop-blur-md supports-[backdrop-filter]:bg-background/80 sm:-mx-10 sm:px-10 xl:-mx-14 xl:px-14"
    >
      <div className="flex items-stretch">
        <div className="relative min-w-0 flex-1">
          <div ref={scroller} className="relative overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <ul className="flex w-max gap-0.5 sm:gap-1">
              {tabs.map((tab) => {
                const active = isActive(tab);
                return (
                  <li key={tab.key}>
                    <Link href={tab.href} scroll={false} aria-current={current(tab)} className={tabClass(active)}>
                      {tab.label}
                      <Count tab={tab} value={countFor(tab)} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          {/* Mouse only: touch screens swipe, and keyboard focus scrolls each tab into view by itself. */}
          {edges.start ? (
            <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex w-12 items-center bg-gradient-to-r from-background via-background/85 to-transparent">
              <button type="button" tabIndex={-1} onClick={() => nudge(-1)} className="pointer-events-auto hidden h-11 w-9 cursor-pointer items-center justify-start text-muted-foreground transition-colors hover:text-foreground pointer-fine:flex">
                <ChevronLeft className="size-4" strokeWidth={2} />
              </button>
            </div>
          ) : null}
          {edges.end ? (
            <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 flex w-12 items-center justify-end bg-gradient-to-l from-background via-background/85 to-transparent">
              <button type="button" tabIndex={-1} onClick={() => nudge(1)} className="pointer-events-auto hidden h-11 w-9 cursor-pointer items-center justify-end text-muted-foreground transition-colors hover:text-foreground pointer-fine:flex">
                <ChevronRight className="size-4" strokeWidth={2} />
              </button>
            </div>
          ) : null}
        </div>
        {more.length ? (
          <div className="ml-1 flex shrink-0 items-stretch border-l border-border/70 pl-1">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger className={cn(tabClass(moreActive), "group cursor-pointer aria-expanded:text-foreground")}>
                More
                <ChevronDown aria-hidden className="size-3.5 transition-transform group-aria-expanded:rotate-180" strokeWidth={2} />
              </PopoverTrigger>
              <PopoverContent side="bottom" align="end" sideOffset={6} className="w-60 gap-0 rounded-2xl p-1.5 shadow-lg">
                <ul aria-label="More project sections" className="grid gap-0.5">
                  {more.map((tab) => {
                    const active = isActive(tab);
                    return (
                      <li key={tab.key}>
                        <Link
                          href={tab.href}
                          scroll={false}
                          aria-current={current(tab)}
                          onClick={() => setOpen(false)}
                          className={cn("flex h-11 items-center gap-2 rounded-lg px-3 text-[14px] transition-colors hover:bg-muted pointer-fine:h-10", active ? "font-medium text-foreground" : "text-foreground/85")}
                        >
                          <span className="flex-1">{tab.label}</span>
                          <Count tab={tab} value={countFor(tab)} />
                          {active ? <Check aria-hidden className="size-4 text-muted-foreground" strokeWidth={2} /> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </PopoverContent>
            </Popover>
          </div>
        ) : null}
      </div>
    </nav>
  );
}
