"use client";

import {
  Activity,
  BellRing,
  BookOpen,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileText,
  Files,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  ListChecks,
  ListTodo,
  Mail,
  MapPin,
  MessageSquare,
  MonitorSmartphone,
  NotebookPen,
  Package,
  Palette,
  PencilRuler,
  Presentation,
  Rotate3d,
  Receipt,
  Ruler,
  Scan,
  ScrollText,
  Settings,
  Sofa,
  SquarePen,
  SwatchBook,
  Truck,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { cn } from "@/lib/utils";

/**
 * One page of a project. `match` lists the first part of the address after the project that belongs to the page,
 * with "" for the project's own page. A count is set only when something on the page is waiting on the studio: it
 * shows as quiet words, such as "12 to choose", and `countText` is read out in full by screen readers.
 */
export type ProjectTab = { key: string; label: string; icon: string; description: string; href: string; match: string[]; count?: number; countShort?: string; countText?: string; clearText?: string };

/**
 * A named set of project pages, such as Design. `href` is the area's own landing page, which shows its pages as
 * tiles; `match` names its folder. A group with one page is a plain link with no second row.
 */
export type ProjectGroup = { key: string; label: string; icon: string; href: string; match: string[]; pages: ProjectTab[] };

// Icons are named in the navigation (which is built on the server) and drawn here.
const icons: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  design: Palette,
  client: Users,
  delivery: Truck,
  budget: Wallet,
  project: FolderKanban,
  brief: ScrollText,
  rooms: LayoutTemplate,
  inspiration: ImageIcon,
  moodboard: LayoutGrid,
  schemes: Sofa,
  selections: ListChecks,
  renders: Camera,
  plans: Ruler,
  tour: Rotate3d,
  finishes: SwatchBook,
  samples: Package,
  fit: Scan,
  presentations: Presentation,
  approvals: ClipboardCheck,
  portal: MonitorSmartphone,
  messages: MessageSquare,
  meetings: NotebookPen,
  orders: FileText,
  deliveries: Calendar,
  mail: Mail,
  visits: MapPin,
  alerts: BellRing,
  invoices: Receipt,
  variations: SquarePen,
  time: Clock,
  details: PencilRuler,
  tasks: ListTodo,
  documents: Files,
  team: Users,
  settings: Settings,
  activity: Activity,
  learn: BookOpen,
};

export function ProjectIcon({ name, className }: { name: string; className?: string }) {
  const Shape = icons[name] ?? LayoutDashboard;
  return <Shape aria-hidden className={cn("size-4 shrink-0", className)} strokeWidth={1.7} />;
}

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

/** Shows its children on every project page except the overview, which has its own key numbers. */
export function OffOverview({ base, children }: { base: string; children: ReactNode }) {
  return useSection(base) === "" ? null : <>{children}</>;
}

// What is waiting beside a page or group name, as quiet words, with the full words for screen readers.
function Needs({ short, text, className }: { short?: string; text?: string; className?: string }) {
  if (!short) return null;
  return (
    <>
      <span aria-hidden className={cn("whitespace-nowrap text-[12px] font-normal text-muted-foreground", className)}>
        {short}
      </span>
      {text ? <span className="sr-only">, {text}</span> : null}
    </>
  );
}

const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring/60";

type NeedsWords = { short?: string; text?: string };

/**
 * The pages of the current area as a row of compact buttons. The current page is filled; the others are quiet. On a
 * narrow screen the row scrolls sideways, and its edges fade where there is more to see.
 */
function PageMenu({ group, isActive, current, needsFor }: { group: ProjectGroup; isActive: (t: ProjectTab) => boolean; current: (t: ProjectTab) => "page" | "true" | undefined; needsFor: (t: ProjectTab) => NeedsWords }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState({ start: false, end: false });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const start = el.scrollLeft > 2;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setFade((f) => (f.start === start && f.end === end ? f : { start, end }));
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Bring the current page into view when it starts off the edge, without moving the page itself.
    const here = el.querySelector<HTMLElement>("[aria-current]");
    if (here && (here.offsetLeft < el.scrollLeft || here.offsetLeft + here.offsetWidth > el.scrollLeft + el.clientWidth)) el.scrollLeft = here.offsetLeft - 24;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [group.key, measure]);

  const edge = "2rem";
  const mask = fade.start || fade.end ? `linear-gradient(to right, ${fade.start ? "transparent" : "black"}, black ${fade.start ? edge : "0px"}, black calc(100% - ${fade.end ? edge : "0px"}), ${fade.end ? "transparent" : "black"})` : undefined;

  return (
    <div
      ref={scroller}
      data-page-row
      data-guide="project.page-menu"
      onScroll={measure}
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      className="-mx-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <ul aria-label={`${group.label} pages`} className="flex h-12 w-max items-center gap-1.5 px-1">
        {group.pages.map((tab) => {
          const here = isActive(tab);
          const needs = needsFor(tab);
          return (
            <li key={tab.key} className="flex">
              <Link
                href={tab.href}
                scroll={false}
                aria-current={current(tab)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] transition-colors pointer-coarse:h-10",
                  focusRing,
                  here ? "bg-foreground font-medium text-background" : "bg-card text-muted-foreground ring-1 ring-inset ring-border hover:bg-muted hover:text-foreground",
                )}
              >
                <ProjectIcon name={tab.icon} className={cn("size-3.5", here ? "opacity-90" : "opacity-80")} />
                {tab.label}
                <Needs short={needs.short} text={needs.text} className={here ? "text-background/80" : undefined} />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The pages of one area with a line about each, for the area's panel and the phone sheet. */
function PageList({ group, isActive, current, needsFor, onPick, big }: { group: ProjectGroup; isActive: (t: ProjectTab) => boolean; current: (t: ProjectTab) => "page" | "true" | undefined; needsFor: (t: ProjectTab) => NeedsWords; onPick: () => void; big?: boolean }) {
  return group.pages.map((tab) => {
    const here = isActive(tab);
    const needs = needsFor(tab);
    return (
      <li key={tab.key}>
        <Link
          href={tab.href}
          scroll={false}
          aria-current={current(tab)}
          onClick={onPick}
          className={cn("flex h-14 items-center gap-3 rounded-lg px-2.5 transition-colors hover:bg-muted", big && "h-15", focusRing, here && "bg-muted ring-1 ring-inset ring-foreground/10")}
        >
          <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", here ? "bg-foreground text-background" : "bg-background text-foreground/80 ring-1 ring-border")}>
            <ProjectIcon name={tab.icon} className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate font-medium text-foreground", big ? "text-[16px]" : "text-[14px]")}>{tab.label}</span>
            {needs.short ? (
              <span className={cn("block truncate font-medium leading-snug text-clay", big ? "text-[13px]" : "text-[12.5px]")}>
                <span aria-hidden>{needs.short}</span>
                {needs.text ? <span className="sr-only">{needs.text}</span> : null}
              </span>
            ) : tab.clearText ? (
              <span className={cn("block truncate leading-snug text-sage", big ? "text-[13px]" : "text-[12.5px]")}>{tab.clearText}</span>
            ) : (
              <span className={cn("block truncate leading-snug text-muted-foreground", big ? "text-[13px]" : "text-[12.5px]")}>{tab.description}</span>
            )}
          </span>
          {here ? <Check aria-hidden className="size-4 shrink-0 text-foreground/70" strokeWidth={2} /> : null}
        </Link>
      </li>
    );
  });
}

/**
 * A project's navigation, under its header. It stays at the top of the screen while scrolling.
 *
 * The first row has the project's areas, each with an icon. The current area has a filled background. On wide
 * screens each area opens a panel listing its pages with a line about each. On phones and tablets one button names
 * the current area and opens a full height sheet of every page. The second row has the current area's pages as
 * compact buttons, and is left out for an area with one page, such as Overview.
 */
export function ProjectTabs({ base, groups }: { base: string; groups: ProjectGroup[] }) {
  const section = useSection(base);
  const pathname = usePathname();
  const bar = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);

  // Opening the Messages page marks the messages read, so the words go once it has been opened, until more arrive.
  const pages = groups.flatMap((g) => g.pages);
  const unread = pages.find((t) => t.key === "messages")?.count ?? 0;
  const [seenUnread, setSeenUnread] = useState(0);
  if (section === "messages" && unread && seenUnread !== unread) setSeenUnread(unread);
  const hidden = (tab: ProjectTab) => tab.key === "messages" && (section === "messages" || seenUnread === unread);
  const needsFor = (tab: ProjectTab): NeedsWords => (hidden(tab) || !tab.count ? {} : { short: tab.countShort, text: tab.countText });
  const groupNeeds = (group: ProjectGroup): NeedsWords => {
    const waiting = group.pages.filter((p) => !hidden(p) && p.count && p.countShort);
    if (!waiting.length) return {};
    if (waiting.length === 1) return { short: waiting[0].countShort, text: waiting[0].countText };
    return { short: `${waiting.reduce((n, p) => n + (p.count ?? 0), 0)} waiting`, text: waiting.map((p) => p.countText).join(", ") };
  };

  const isActive = (tab: ProjectTab) => tab.match.includes(section);
  // The link for this exact page is the current page. On a page further in, such as one render, it is the current section.
  const current = (tab: ProjectTab) => (!isActive(tab) ? undefined : pathname === tab.href ? ("page" as const) : ("true" as const));
  const activeGroup = groups.find((g) => g.match.includes(section) || g.pages.some(isActive)) ?? groups[0];
  const onLanding = activeGroup.match.includes(section);
  // The second row is always there, so the bar is the same height on every page and nothing moves between pages.
  // On an area with one page, such as Overview, it holds shortcuts to the pages used most.
  const shortcutKeys = ["brief", "rooms", "selections", "renders", "presentations", "orders", "tasks", "budget"];
  const shortcuts: ProjectGroup = { key: "shortcuts", label: "Shortcut", icon: "overview", href: activeGroup.href, match: [], pages: shortcutKeys.flatMap((k) => pages.filter((p) => p.key === k)) };
  const rowGroup = activeGroup.pages.length > 1 ? activeGroup : shortcuts;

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
  const closeSheet = useCallback(() => sheet.current?.close(), []);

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

  // An area in the first row: icon and name, with a filled background when it is the current area. Hovering only
  // tints it, so it can never be mistaken for the current one.
  const areaClass = (active: boolean) =>
    cn(
      "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[14px] transition-colors pointer-coarse:h-10",
      focusRing,
      active ? "bg-muted font-semibold text-foreground ring-1 ring-inset ring-foreground/10" : "font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground",
    );

  const activeNeeds = groupNeeds(activeGroup);

  return (
    <nav
      ref={bar}
      aria-label="Project sections"
      data-guide="project.menu"
      className="sticky top-(--tabs-top) z-20 -mx-5 mb-6 mt-4 border-b border-border/80 bg-background/90 px-5 backdrop-blur-md supports-[backdrop-filter]:bg-background/85 sm:-mx-10 sm:px-10 xl:-mx-14 xl:px-14"
    >
      {/* Wide screens: each area's name goes to its own page; the chevron beside it opens a menu of its pages. */}
      <ul data-areas aria-label="Project areas" className="-mx-1 hidden h-13 items-center gap-1 lg:flex">
        {groups.map((group, index) => {
          const active = group === activeGroup;
          const needs = groupNeeds(group);
          const here = active && (group.pages.length === 1 ? isActive(group.pages[0]) : onLanding);
          const areaLink = (
            <Link
              href={group.pages.length === 1 ? group.pages[0].href : group.href}
              scroll={false}
              aria-current={here ? "page" : active ? "true" : undefined}
              data-guide={`project.menu.${group.key}`}
              className={cn(areaClass(active), group.pages.length > 1 && "rounded-r-none pr-2")}
            >
              <ProjectIcon name={group.icon} />
              {group.label}
              <Needs short={needs.short} text={needs.text} className={needs.short ? "font-medium text-clay" : undefined} />
            </Link>
          );
          if (group.pages.length === 1) {
            return (
              <li key={group.key} className="flex">
                {areaLink}
              </li>
            );
          }
          const shown = open?.key === group.key;
          return (
            <li
              key={group.key}
              className="relative flex"
              onPointerLeave={(e) => {
                if (e.pointerType !== "mouse") return;
                if (open && !open.pinned) wait(200, () => setOpen(null));
              }}
              onBlur={(e) => {
                if (shown && !e.currentTarget.contains(e.relatedTarget)) close();
              }}
            >
              {areaLink}
              <button
                type="button"
                data-area={group.key}
                data-nav-opener
                aria-label={`${group.label} Pages`}
                aria-expanded={shown}
                aria-controls={`project-area-${group.key}`}
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse") return;
                  if (open) {
                    if (timer.current) clearTimeout(timer.current);
                    if (!shown) setOpen({ key: group.key, pinned: false });
                  } else wait(110, () => setOpen({ key: group.key, pinned: false }));
                }}
                onClick={() => {
                  if (timer.current) clearTimeout(timer.current);
                  setOpen(shown && open?.pinned ? null : { key: group.key, pinned: true });
                }}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowDown") return;
                  e.preventDefault();
                  setOpen({ key: group.key, pinned: true });
                  const li = e.currentTarget.parentElement;
                  requestAnimationFrame(() => li?.querySelector<HTMLElement>("[data-panel] a")?.focus());
                }}
                className={cn(
                  "group inline-flex h-9 w-7 cursor-pointer items-center justify-center rounded-r-lg transition-colors pointer-coarse:h-10",
                  focusRing,
                  active ? "bg-muted text-foreground ring-1 ring-inset ring-foreground/10" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <ChevronDown aria-hidden className="size-3.5 opacity-70 transition-transform group-aria-expanded:rotate-180" strokeWidth={2} />
              </button>
              {shown ? (
                <div
                  id={`project-area-${group.key}`}
                  data-panel
                  onKeyDown={onPanelKey}
                  onPointerEnter={() => timer.current && clearTimeout(timer.current)}
                  className={cn(
                    "absolute top-[calc(100%+0.375rem)] z-30 w-[40rem] max-w-[calc(100vw-22rem)] rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-lg",
                    index >= groups.length - 2 && index > 1 ? "right-0" : "left-0",
                  )}
                >
                  <ul aria-label={`${group.label} pages`} className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-0.5">
                    <PageList group={group} isActive={isActive} current={current} needsFor={needsFor} onPick={close} />
                  </ul>
                  <Link href={group.href} onClick={close} className={cn("mt-1.5 flex items-center justify-between rounded-lg border-t border-border/70 px-2.5 pt-2.5 pb-1 text-[13px] font-medium text-muted-foreground hover:text-foreground", focusRing)}>
                    All of {group.label}
                    <ChevronDown aria-hidden className="size-3.5 -rotate-90" strokeWidth={2} />
                  </Link>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {/* Phones and tablets: the areas in a row that scrolls sideways, each going to its own page, and All Pages. */}
      <div className="flex h-13 items-center gap-1 lg:hidden">
        <ul aria-label="Project areas" className="-mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {groups.map((group) => {
            const active = group === activeGroup;
            return (
              <li key={group.key} className="flex shrink-0">
                <Link href={group.pages.length === 1 ? group.pages[0].href : group.href} scroll={false} aria-current={active ? "true" : undefined} data-guide={`project.menu.${group.key}`} className={areaClass(active)}>
                  <ProjectIcon name={group.icon} />
                  {group.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          data-nav-opener
          aria-haspopup="dialog"
          aria-label={`All Pages${activeNeeds.text ? `, ${activeNeeds.text}` : ""}`}
          onClick={() => sheet.current?.showModal()}
          className={cn("inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground ring-1 ring-inset ring-border hover:text-foreground", focusRing)}
        >
          <ChevronDown aria-hidden className="size-4" strokeWidth={2} />
        </button>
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
                <Link href={group.pages.length === 1 ? group.pages[0].href : group.href} onClick={closeSheet} className="mb-1 flex items-center gap-2 px-2 text-[13px] font-semibold text-foreground">
                  <ProjectIcon name={group.icon} className="size-4 text-muted-foreground" />
                  {group.label}
                </Link>
                <ul className="grid gap-0.5 sm:grid-cols-2 sm:gap-x-4">
                  <PageList group={group} isActive={isActive} current={current} needsFor={needsFor} onPick={closeSheet} big />
                </ul>
              </section>
            ))}
          </div>
        </dialog>
      </div>

      {/* The current area's pages, or shortcuts on an area with one page. */}
      <div className="border-t border-border/60">
        <PageMenu group={rowGroup} isActive={isActive} current={current} needsFor={needsFor} />
      </div>
    </nav>
  );
}
