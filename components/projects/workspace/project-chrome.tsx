"use client";

import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { cn } from "@/lib/utils";

/**
 * One page of a project. `match` lists the first part of the address after the project that belongs to the page,
 * with "" for the project's own page. A count is always read out with its words. It is shown as a small plain
 * number only when `attention` is set, for things waiting on someone: unread messages, items to choose, open alerts.
 */
export type ProjectTab = { key: string; label: string; description: string; href: string; match: string[]; count?: number; countText?: string; attention?: boolean };

/** A named set of project pages, such as Design. A group with one page is shown as a plain link. */
export type ProjectGroup = { key: string; label: string; pages: ProjectTab[] };

// The part of the address after the project, such as "renders", or "" on the project's own page.
function useSection(base: string): string {
  const pathname = usePathname() ?? "";
  if (!pathname.startsWith(base)) return "";
  return pathname.slice(base.length).split("/").filter(Boolean)[0] ?? "";
}

/** Projects, then the project. The project name links back to its overview from every other tab. */
export function ProjectCrumbs({ base, name }: { base: string; name: string }) {
  const onOverview = useSection(base) === "";
  return <Breadcrumbs className="mb-2.5" items={[{ label: "Projects", href: "/projects" }, { label: name, href: onOverview ? undefined : base }]} />;
}

/**
 * The project name. On the overview it is the page's main heading. On the other tabs each page has its own main
 * heading, such as Selections, so the name is shown the same way but is not a heading.
 */
export function ProjectTitle({ base, name }: { base: string; name: string }) {
  const Tag = useSection(base) === "" ? "h1" : "p";
  return <Tag className="min-w-0 break-words font-heading text-[1.5rem] font-normal leading-[1.15] tracking-[-0.01em] sm:text-[1.875rem]">{name}</Tag>;
}

/** Shows its children on the project overview only. */
export function OnOverview({ base, children }: { base: string; children: ReactNode }) {
  return useSection(base) === "" ? <>{children}</> : null;
}

// A count beside a page or group name: a small plain number when it needs attention, and its words for screen readers.
function Count({ value, text, show }: { value: number; text?: string; show?: boolean }) {
  if (!value) return null;
  return (
    <>
      {show ? (
        <span aria-hidden className="text-[12px] font-semibold tabular-nums leading-none text-brand">
          {value > 99 ? "99+" : value}
        </span>
      ) : null}
      {text ? <span className="sr-only">, {text}</span> : null}
    </>
  );
}

const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring/60";

/**
 * A project's navigation, under its header. It stays at the top of the screen while scrolling and is always the
 * same height, so moving between pages never makes it jump.
 *
 * On wide screens there are two rows. The first has the project's areas: each opens a panel listing its pages with
 * a line about each, on hover, focus or click. The second row has the pages of the current area as plain links,
 * for one click moves between neighbours. On phones and tablets one button names the current page and opens a full
 * height sheet of every page, with arrows either side for the page before and after.
 */
export function ProjectTabs({ base, groups }: { base: string; groups: ProjectGroup[] }) {
  const section = useSection(base);
  const pathname = usePathname();
  const bar = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const pages = groups.flatMap((g) => g.pages);

  // Opening the Messages page marks the messages read, so the number goes once it has been opened, until more arrive.
  const unread = pages.find((t) => t.key === "messages")?.count ?? 0;
  const [seenUnread, setSeenUnread] = useState(0);
  if (section === "messages" && unread && seenUnread !== unread) setSeenUnread(unread);
  const countFor = (tab: ProjectTab) => (tab.key === "messages" && (section === "messages" || seenUnread === unread) ? 0 : (tab.count ?? 0));

  const isActive = (tab: ProjectTab) => tab.match.includes(section);
  // The link for this exact page is the current page. On a page further in, such as one render, it is the current section.
  const current = (tab: ProjectTab) => (!isActive(tab) ? undefined : pathname === tab.href ? ("page" as const) : ("true" as const));
  const activeGroup = groups.find((g) => g.pages.some(isActive)) ?? groups[0];
  const activeIndex = pages.findIndex(isActive);
  const activePage = pages[activeIndex] ?? pages[0];
  const before = activeIndex > 0 ? pages[activeIndex - 1] : undefined;
  const after = activeIndex >= 0 && activeIndex < pages.length - 1 ? pages[activeIndex + 1] : undefined;

  // Which area's panel is open, and whether a click or the keyboard opened it (then it stays until closed).
  const [open, setOpen] = useState<{ key: string; pinned: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wait = (ms: number, then: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(then, ms);
  };
  const close = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(null);
  }, []);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // A click anywhere else, or Escape, closes the panel. Escape hands focus back to the area's button.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !bar.current?.querySelector("[data-areas]")?.contains(e.target)) close();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const button = bar.current?.querySelector<HTMLElement>(`[data-area="${open.key}"]`);
      if (button?.parentElement?.contains(document.activeElement)) button.focus();
      close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // Moving between pages must not make the bar jump. The links do not scroll the page; here, when the bar is
  // pinned to the top, the page is put where the bar first pins, so the new page starts from its beginning
  // with the bar exactly where it was. When the header is still in view nothing moves at all.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    setOpen(null);
    sheet.current?.close();
    const nav = bar.current;
    const mark = nav?.previousElementSibling as HTMLElement | null;
    if (!nav || !mark) return;
    const pinAt = Number.parseFloat(getComputedStyle(nav).top) || 0;
    const pinnedFrom = mark.getBoundingClientRect().bottom + window.scrollY - pinAt + Number.parseFloat(getComputedStyle(nav).marginTop || "0");
    if (window.scrollY > pinnedFrom) window.scrollTo({ top: pinnedFrom, behavior: "instant" });
  }, [pathname]);

  // Arrow keys move through an open panel's pages. Down from the area's button goes into the panel.
  const onPanelKey = (e: KeyboardEvent<HTMLElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const links = [...e.currentTarget.querySelectorAll<HTMLElement>("a")];
    if (!links.length) return;
    e.preventDefault();
    const at = links.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : e.key === "ArrowDown" ? (at + 1) % links.length : (at - 1 + links.length) % links.length;
    links[next].focus();
  };

  // Level one and two share these: the current one has full contrast text and a solid line under it. Hovering
  // changes the text colour only, so it can never be mistaken for the current one.
  const rowLink = (active: boolean, height: string) =>
    cn(
      "relative inline-flex items-center gap-1.5 rounded-md whitespace-nowrap transition-colors",
      "after:absolute after:-bottom-px after:h-0.5 after:rounded-full",
      height,
      focusRing,
      active ? "text-foreground after:bg-foreground" : "text-muted-foreground after:bg-transparent hover:text-foreground",
    );

  const attentionIn = (group: ProjectGroup) => group.pages.filter((p) => p.attention).reduce((sum, p) => sum + countFor(p), 0);
  const attentionText = (group: ProjectGroup) =>
    group.pages
      .filter((p) => p.attention && countFor(p) && p.countText)
      .map((p) => p.countText)
      .join(", ");

  return (
    <nav
      ref={bar}
      aria-label="Project sections"
      className="sticky top-(--tabs-top) z-20 -mx-5 mb-6 mt-4 border-b border-border/80 bg-background/90 px-5 backdrop-blur-md supports-[backdrop-filter]:bg-background/85 sm:-mx-10 sm:px-10 xl:-mx-14 xl:px-14"
    >
      {/* Wide screens: the areas, then the current area's pages. */}
      <div className="hidden lg:block">
        <ul data-areas aria-label="Project areas" className="-mx-2.5 flex h-11 items-stretch gap-1 border-b border-border/60 pointer-coarse:h-12">
          {groups.map((group, index) => {
            const active = group === activeGroup;
            if (group.pages.length === 1 && group.key === group.pages[0].key) {
              const tab = group.pages[0];
              return (
                <li key={group.key} className="flex">
                  <Link href={tab.href} scroll={false} aria-current={current(tab)} className={rowLink(active, "px-2.5 text-[14px] font-medium after:inset-x-2.5")}>
                    {tab.label}
                    <Count value={countFor(tab)} text={tab.countText} show={tab.attention} />
                  </Link>
                </li>
              );
            }
            const shown = open?.key === group.key;
            const wide = group.pages.length > 5;
            return (
              <li
                key={group.key}
                className="relative flex"
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse") return;
                  if (open) {
                    if (timer.current) clearTimeout(timer.current);
                    if (!shown) setOpen({ key: group.key, pinned: false });
                  } else wait(110, () => setOpen({ key: group.key, pinned: false }));
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType !== "mouse") return;
                  if (!open) return void (timer.current && clearTimeout(timer.current));
                  if (!open.pinned) wait(200, () => setOpen(null));
                }}
                onBlur={(e) => {
                  if (shown && !e.currentTarget.contains(e.relatedTarget)) close();
                }}
              >
                <button
                  type="button"
                  data-area={group.key}
                  data-nav-opener
                  aria-expanded={shown}
                  aria-controls={`project-area-${group.key}`}
                  aria-current={active ? "true" : undefined}
                  onClick={() => {
                    if (timer.current) clearTimeout(timer.current);
                    setOpen(shown && open?.pinned ? null : { key: group.key, pinned: true });
                  }}
                  onFocus={(e) => {
                    if (!shown && e.currentTarget.matches(":focus-visible")) setOpen({ key: group.key, pinned: false });
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowDown") return;
                    e.preventDefault();
                    setOpen({ key: group.key, pinned: true });
                    const li = e.currentTarget.parentElement;
                    requestAnimationFrame(() => li?.querySelector<HTMLElement>("[data-panel] a")?.focus());
                  }}
                  className={cn(rowLink(active, "px-2.5 text-[14px] font-medium after:inset-x-2.5"), "group cursor-pointer aria-expanded:text-foreground")}
                >
                  {group.label}
                  <Count value={attentionIn(group)} text={attentionText(group)} show />
                  <ChevronDown aria-hidden className="size-3.5 opacity-60 transition-transform group-aria-expanded:rotate-180" strokeWidth={2} />
                </button>
                {shown ? (
                  <div
                    id={`project-area-${group.key}`}
                    data-panel
                    onKeyDown={onPanelKey}
                    className={cn(
                      "absolute top-full z-30 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg",
                      wide ? "w-[40rem] max-w-[calc(100vw-22rem)]" : "w-[21rem]",
                      index >= groups.length - 2 && index > 1 ? "right-0" : "left-0",
                    )}
                  >
                    <ul aria-label={`${group.label} pages`} className={cn("grid gap-0.5", wide && "grid-cols-2")}>
                      {group.pages.map((tab) => {
                        const here = isActive(tab);
                        return (
                          <li key={tab.key}>
                            <Link
                              href={tab.href}
                              scroll={false}
                              aria-current={current(tab)}
                              onClick={close}
                              className={cn("flex min-h-12 items-center gap-2 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-muted", focusRing, here && "bg-muted")}
                            >
                              <span className="min-w-0 flex-1">
                                <span className="flex items-baseline gap-1.5 text-[14px] font-medium text-foreground">
                                  {tab.label}
                                  <Count value={countFor(tab)} text={tab.countText} show={tab.attention} />
                                </span>
                                <span className="block text-[12.5px] leading-snug text-muted-foreground">{tab.description}</span>
                              </span>
                              {here ? <Check aria-hidden className="size-4 shrink-0 text-foreground/70" strokeWidth={2} /> : null}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        {/* Always present, even for an area with one page, so the bar is the same height on every page. */}
        <div className="-mx-2.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ul aria-label={`${activeGroup.label} pages`} className="flex h-10 w-max items-stretch gap-0.5 pointer-coarse:h-11">
            {activeGroup.pages.map((tab) => (
              <li key={tab.key} className="flex">
                <Link href={tab.href} scroll={false} aria-current={current(tab)} className={rowLink(isActive(tab), "px-2.5 text-[13.5px] after:inset-x-2.5")}>
                  {tab.label}
                  <Count value={countFor(tab)} text={tab.countText} show={tab.attention} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Phones and tablets: the current page as a button that opens every page, with the pages either side. */}
      <div className="-mx-2 flex h-12 items-center gap-1 lg:hidden">
        {before ? (
          <Link href={before.href} scroll={false} aria-label={`Previous Page, ${before.label}`} className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground", focusRing)}>
            <ChevronLeft aria-hidden className="size-5" strokeWidth={1.8} />
          </Link>
        ) : (
          <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center text-foreground/20">
            <ChevronLeft className="size-5" strokeWidth={1.8} />
          </span>
        )}
        <button
          type="button"
          data-nav-opener
          aria-haspopup="dialog"
          onClick={() => sheet.current?.showModal()}
          className={cn("flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md px-2 text-[15px]", focusRing)}
        >
          <span className="sr-only">Project Pages, Current Page: </span>
          {activeGroup.label !== activePage.label ? <span className="shrink-0 text-muted-foreground">{activeGroup.label}</span> : null}
          {activeGroup.label !== activePage.label ? <span aria-hidden className="text-foreground/30">/</span> : null}
          <span className="truncate font-medium text-foreground">{activePage.label}</span>
          <Count value={countFor(activePage)} text={activePage.countText} show={activePage.attention} />
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={2} />
        </button>
        {after ? (
          <Link href={after.href} scroll={false} aria-label={`Next Page, ${after.label}`} className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground", focusRing)}>
            <ChevronRight aria-hidden className="size-5" strokeWidth={1.8} />
          </Link>
        ) : (
          <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center text-foreground/20">
            <ChevronRight className="size-5" strokeWidth={1.8} />
          </span>
        )}
        <dialog ref={sheet} aria-label="Project Pages" className="m-0 h-dvh max-h-none w-screen max-w-none bg-background p-0 text-foreground backdrop:bg-foreground/30 open:flex open:flex-col">
          <div className="flex items-center justify-between border-b border-border px-5 py-2">
            <p className="font-heading text-xl">Project Pages</p>
            <button type="button" className="-mr-2 inline-flex h-11 cursor-pointer items-center gap-2 px-2 text-[15px] font-medium" onClick={() => sheet.current?.close()}>
              <X className="size-5" aria-hidden />
              Close
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-[max(2rem,env(safe-area-inset-bottom))] pt-3 sm:px-8">
            {groups.map((group) => (
              <section key={group.key} aria-label={group.label} className="mb-4">
                <p className="eyebrow mb-1 px-2">{group.label}</p>
                <ul className="grid gap-0.5 sm:grid-cols-2 sm:gap-x-4">
                  {group.pages.map((tab) => {
                    const here = isActive(tab);
                    return (
                      <li key={tab.key}>
                        <Link
                          href={tab.href}
                          scroll={false}
                          aria-current={current(tab)}
                          onClick={() => sheet.current?.close()}
                          className={cn("flex min-h-13 items-center gap-2 rounded-lg px-2 py-1.5", focusRing, here && "bg-muted")}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline gap-1.5 text-[16px] font-medium">
                              {tab.label}
                              <Count value={countFor(tab)} text={tab.countText} show={tab.attention} />
                            </span>
                            <span className="block text-[13px] leading-snug text-muted-foreground">{tab.description}</span>
                          </span>
                          {here ? <Check aria-hidden className="size-4 shrink-0 text-foreground/70" strokeWidth={2} /> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </dialog>
      </div>
    </nav>
  );
}
