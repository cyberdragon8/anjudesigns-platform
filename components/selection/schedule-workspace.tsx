"use client";

import { MoreHorizontal, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { numberItems } from "@/app/(app)/projects/[projectId]/schedule/actions";
import { findOptions } from "@/app/(app)/projects/selection-actions";
import { genericFailure } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { FieldDef } from "@/lib/selection/custom-fields";
import { filterCount, groupLabels, groupLines, initialView, presetConfig, viewColumns, type SavedView, type ViewConfig } from "@/lib/selection/views";
import { applyChange, chosenOption, findItem, itemLines, scheduleSums, spentAgainstBudget, sumLines, type Line, type ScheduleChange, type ScheduleView } from "@/lib/selection/view-model";
import { cn } from "@/lib/utils";
import { IconButton } from "./bits";
import { FieldsManager, type StudioFieldRow } from "./fields-manager";
import { GroupSection, ScheduleHead } from "./group-section";
import { OptionsDrawer } from "./options-drawer";
import { goToRoom, RoomPicker, RoomRail, RoomStrip, useActiveRoom, useRailCollapsed, type NavRoom } from "./room-nav";
import { ScheduleProvider, type ActionResult, type DrawerTab, type ScheduleContextValue } from "./schedule-context";
import { SummaryBar } from "./summary-bar";
import { ViewControls } from "./view-controls";

type Open = { itemId: string; tab: DrawerTab; removing: boolean; opened: number };
const groupNavLabels = { room: "Rooms", supplier: "Suppliers", category: "Categories", status: "Statuses", revision: "Revisions" } as const;
const menuItem = "min-h-9 px-2.5 pointer-coarse:min-h-11";
// Where the bars at the top of the page end. The figures and the rooms list below them stay in view from here.
const underTabs = "top-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+1px)]";

/** Whether a line matches words typed in the search box: its name, code, or the product, supplier or brand chosen. */
function matches(line: Line, words: string[]) {
  const chosen = chosenOption(line.item);
  const haystack = [line.item.name, line.item.docCode, chosen?.title, chosen?.supplierName, chosen?.brand, chosen?.sku].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => haystack.includes(w));
}

/**
 * The Selections page: a band of project figures that stays in view, a list of rooms to move between, and each
 * room's items as a schedule table. Selecting, locking and changing a quantity show at once and are then confirmed
 * by the server. The bar above the schedule switches between schedules and layouts, groups, filters and saves views.
 */
export function ScheduleWorkspace({ view: saved, canSeeCosts, fields, studioFields, views, children }: { view: ScheduleView; canSeeCosts: boolean; fields: FieldDef[]; studioFields: StudioFieldRow[]; views: SavedView[]; children?: ReactNode }) {
  const router = useRouter();
  const [view, applyOptimistic] = useOptimistic(saved, applyChange);
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState<Open | null>(null);
  const [finding, setFinding] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ itemId: string; text: string } | null>(null);
  const [collapsed, setCollapsed] = useRailCollapsed();
  // Starts on the person's own default view, then the team's, then the standard schedule.
  const [start] = useState(() => initialView(views));
  const [config, setConfig] = useState<ViewConfig>(() => start?.config ?? presetConfig());
  const [activeViewId, setActiveViewId] = useState<string | null>(start?.id ?? null);
  const [managingFields, setManagingFields] = useState(false);
  const [query, setQuery] = useState("");
  const [addRequest, setAddRequest] = useState<{ roomId: string; n: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const phoneBar = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);

  const change = useCallback(
    (next: ScheduleChange | null, work: () => Promise<ActionResult | null>, done?: string) => {
      startTransition(async () => {
        if (next) applyOptimistic(next);
        const result = await work().catch(() => null);
        if (!result?.ok) toast.error((result && "formError" in result && result.formError) || genericFailure);
        else if (done) toast.success(done);
        // Read the figures again inside the same transition, so the change stays on screen until they arrive.
        startTransition(() => router.refresh());
      });
    },
    [applyOptimistic, router],
  );

  const find = useCallback(
    async (itemId: string) => {
      setFinding(itemId);
      setNotice(null);
      const result = await findOptions(view.projectId, itemId).catch(() => null);
      setFinding(null);
      if (!result) return void toast.error(genericFailure);
      if (!result.ok) return void toast.error(result.formError);
      if (result.added) toast.success(result.added === 1 ? "1 product found" : `${result.added} products found`);
      if (result.message) setNotice({ itemId, text: result.message });
      refresh();
    },
    [view.projectId, refresh],
  );

  const openItem = useCallback<ScheduleContextValue["openItem"]>(
    (itemId, how) => {
      setOpen((prev) => ({ itemId, tab: how?.tab ?? (how?.edit ? "details" : "options"), removing: Boolean(how?.remove), opened: (prev?.opened ?? 0) + 1 }));
      if (how?.find) void find(itemId);
    },
    [find],
  );

  const requestAdd = useCallback((roomId: string) => {
    setAddRequest((prev) => ({ roomId, n: (prev?.n ?? 0) + 1 }));
    // Once the form is open, bring it into view and put the cursor in its first box.
    window.setTimeout(() => {
      const form = document.getElementById(`room-add-${roomId}`);
      if (!form) return goToRoom(roomId);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      form.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
      form.querySelector<HTMLElement>("input, textarea, select")?.focus({ preventScroll: true });
    }, 60);
  }, []);

  // The height of whichever bar stays at the top sets where the column headings and room headings stick, and where a
  // room stops when it is jumped to. On a wide screen that is the figures; on a phone or tablet, the room picker.
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const wide = window.matchMedia("(min-width: 64rem)");
    const set = () => {
      const el = wide.matches ? bar.current : phoneBar.current;
      host.style.setProperty("--schedule-bar", `${el?.offsetHeight ?? 0}px`);
    };
    set();
    const observer = new ResizeObserver(set);
    if (bar.current) observer.observe(bar.current);
    if (phoneBar.current) observer.observe(phoneBar.current);
    wide.addEventListener("change", set);
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", set);
    };
  }, []);

  // Each room's table scrolls sideways on its own when the columns are wider than the screen. The headings and
  // every other room follow, so the columns always line up.
  useEffect(() => {
    const host = table.current;
    if (!host) return;
    let syncing = false;
    const onScroll = (e: Event) => {
      const source = e.target as HTMLElement;
      if (syncing || !(source instanceof HTMLElement) || !source.hasAttribute("data-sync-x")) return;
      syncing = true;
      host.querySelectorAll<HTMLElement>("[data-sync-x]").forEach((el) => {
        if (el !== source && el.scrollLeft !== source.scrollLeft) el.scrollLeft = source.scrollLeft;
      });
      requestAnimationFrame(() => (syncing = false));
    };
    host.addEventListener("scroll", onScroll, true);
    return () => host.removeEventListener("scroll", onScroll, true);
  }, []);

  const sums = useMemo(() => scheduleSums(view), [view]);
  const words = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query]);
  // Searching leaves out the groups with nothing that matches.
  const groups = useMemo(() => {
    const all = groupLines(view, config);
    return words.length ? all.map((g) => ({ ...g, lines: g.lines.filter((l) => matches(l, words)) })).filter((g) => g.lines.length) : all;
  }, [view, config, words]);
  const navRooms = useMemo<NavRoom[]>(
    () =>
      groups.map((group) => {
        const s = sumLines(group.lines);
        return { id: group.key, name: group.label, spentCents: spentAgainstBudget(s, view.gstInclusive), budgetCents: group.room?.budgetCents ?? null, items: group.lines.length, chosen: s.chosen };
      }),
    [groups, view.gstInclusive],
  );
  const active = useActiveRoom(navRooms.map((r) => r.id));
  const columns = useMemo(() => viewColumns(config, { canSeeCosts, fields }), [config, canSeeCosts, fields]);
  const current = findItem(view, open?.itemId ?? null);
  const context = useMemo<ScheduleContextValue>(
    () => ({ projectId: view.projectId, canSeeCosts, view, fields, scheduleType: config.scheduleType, change, openItem, refresh, addRequest, requestAdd }),
    [view, canSeeCosts, fields, config.scheduleType, change, openItem, refresh, addRequest, requestAdd],
  );
  const many = navRooms.length > 1;
  const narrowed = config.scheduleType !== "all" || filterCount(config.filters) > 0 || words.length > 0;
  const byRoom = config.groupBy === "room";
  const table_ = config.layout !== "cards";
  const uncoded = itemLines(view).filter((l) => !l.item.docCode).length;
  const navLabel = groupNavLabels[config.groupBy];

  return (
    <ScheduleProvider value={context}>
      <div ref={root}>
        {/* The figures, and between a tablet and 1400 pixels wide the row of rooms, stay under the project tabs while the
            schedule scrolls. On a phone or tablet the figures scroll away and a room picker stays instead. The list of
            rooms down the side only appears from 1400 pixels wide, where it leaves the table room for every column. */}
        <div ref={bar} data-guide="schedule.totals" className={cn("z-10 -mx-5 px-5 pt-1 pb-3 sm:-mx-10 sm:px-10 lg:sticky lg:border-b lg:border-border/80 lg:bg-background/95 lg:pt-3 lg:backdrop-blur-md xl:-mx-14 xl:px-14", underTabs)}>
          <SummaryBar view={view} sums={sums} canSeeCosts={canSeeCosts} />
          {many ? (
            <div className="mt-2.5 max-lg:hidden min-[1400px]:hidden">
              <RoomStrip rooms={navRooms} active={active} label={navLabel} jumpLabel={config.groupBy === "room" ? "Jump to Room" : `Jump to ${groupLabels[config.groupBy]}`} />
            </div>
          ) : null}
        </div>
        {many ? (
          <div ref={phoneBar} className={cn("sticky z-10 -mx-5 border-b border-border/80 bg-background/95 px-5 py-2 backdrop-blur-md sm:-mx-10 sm:px-10 lg:hidden", underTabs)}>
            <div className="sm:hidden">
              <RoomPicker rooms={navRooms} active={active} jumpLabel={config.groupBy === "room" ? "Jump to Room" : `Jump to ${groupLabels[config.groupBy]}`} />
            </div>
            <div className="max-sm:hidden">
              <RoomStrip rooms={navRooms} active={active} label={navLabel} jumpLabel={config.groupBy === "room" ? "Jump to Room" : `Jump to ${groupLabels[config.groupBy]}`} />
            </div>
          </div>
        ) : null}

        {view.rooms.length === 0 ? (
          <p className="mt-8 text-muted-foreground">
            This project has no rooms yet.{" "}
            <Link href={`/projects/${view.projectId}/rooms`} className="text-foreground underline underline-offset-4">
              Add rooms on the Rooms tab
            </Link>{" "}
            first.
          </p>
        ) : (
          <>
            <ViewControls
              config={config}
              onConfig={setConfig}
              views={views}
              activeViewId={activeViewId}
              onActiveView={setActiveViewId}
              query={query}
              onQuery={setQuery}
              primary={
                byRoom ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button size="sm" className="h-9 gap-1.5 px-3.5 pointer-coarse:h-11" />}>
                      <Plus aria-hidden className="size-4" />
                      Add Item
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="max-h-[min(28rem,70dvh)] w-60 overflow-y-auto">
                      <DropdownMenuGroup>
                        <DropdownMenuLabel className="px-2.5">Add an Item To</DropdownMenuLabel>
                        {view.rooms.map((room) => (
                          <DropdownMenuItem key={room.id} className={menuItem} onClick={() => requestAdd(room.id)}>
                            <span className="min-w-0 flex-1 truncate">{room.name}</span>
                            {room.id === active ? <span className="text-xs text-muted-foreground">In View</span> : null}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null
              }
            >
              <DropdownMenu>
                <DropdownMenuTrigger render={<IconButton label="Schedule Tools" className="size-9 pointer-coarse:size-11" />}>
                  <MoreHorizontal aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuItem
                    className={menuItem}
                    disabled={uncoded === 0}
                    onClick={async () => {
                      const result = await numberItems(view.projectId).catch(() => null);
                      if (!result?.ok) return void toast.error(genericFailure);
                      toast.success(result.numbered === 1 ? "1 item given a code" : `${result.numbered} items given a code`);
                      refresh();
                    }}
                  >
                    {uncoded ? `Number ${uncoded === 1 ? "1 Item" : `${uncoded} Items`} Without a Code` : "Every Item Has a Code"}
                  </DropdownMenuItem>
                  <DropdownMenuItem className={menuItem} onClick={() => setManagingFields(true)}>
                    Custom Fields
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className={menuItem} render={<Link href={`/projects/${view.projectId}/schedule/import`} />}>
                    Import From Excel or CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem className={menuItem} render={<a href={`/api/projects/${view.projectId}/schedule-xlsx${config.scheduleType === "all" ? "" : `?type=${config.scheduleType}`}`} download />}>
                    Export to Excel
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </ViewControls>

            <div className={cn("mt-4 grid items-start gap-x-6", many && (collapsed ? "min-[1400px]:grid-cols-[2.75rem_minmax(0,1fr)]" : "min-[1400px]:grid-cols-[12.5rem_minmax(0,1fr)]"))}>
              {many ? (
                <div className="sticky top-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+1px+var(--schedule-bar,7rem)+0.75rem)] flex max-h-[calc(100dvh-var(--tabs-top,0px)-var(--tabs-h,0px)-var(--schedule-bar,7rem)-1.5rem)] max-[1399px]:hidden">
                  <RoomRail rooms={navRooms} active={active} collapsed={collapsed} onCollapsed={setCollapsed} label={navLabel} />
                </div>
              ) : null}
              {groups.length ? (
                <div data-guide="schedule.table" className="@container min-w-0 overflow-clip rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
                  {/* The column headings show once, at the top, and stay in view under the figures while the rooms scroll. */}
                  <div ref={table} className={cn(table_ ? "[--schedule-head:2.25rem] @max-[50rem]:[--schedule-head:0px]" : "[--schedule-head:0px]")}>
                    {table_ ? <ScheduleHead columns={columns} /> : null}
                    {groups.map((group) => (
                      <GroupSection key={group.key} group={group} columns={columns} layout={config.layout} narrowed={narrowed} />
                    ))}
                  </div>
                </div>
              ) : (
                <p className="rounded-2xl bg-card px-5 py-8 text-center text-muted-foreground shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
                  {words.length ? `No items match "${query.trim()}".` : "Nothing on the schedule matches this view."}{" "}
                  {words.length ? (
                    <button type="button" className="text-foreground underline underline-offset-4" onClick={() => setQuery("")}>
                      Clear Search
                    </button>
                  ) : (
                    "Clear the filters or choose another schedule."
                  )}
                </p>
              )}
            </div>
          </>
        )}
        {/* Budget Tools sit inside the same block, so the figures above stay pinned while they are in view. */}
        {children}
      </div>

      <OptionsDrawer
        key={open ? `${open.itemId}:${open.opened}` : "closed"}
        room={current?.room ?? null}
        item={open ? (current?.item ?? null) : null}
        finding={Boolean(open && finding === open.itemId)}
        notice={open && notice?.itemId === open.itemId ? notice.text : null}
        tab={open?.tab ?? "options"}
        removing={Boolean(open?.removing)}
        onTab={(tab) => setOpen((prev) => (prev ? { ...prev, tab } : prev))}
        onFind={() => (open ? void find(open.itemId) : undefined)}
        onClose={() => setOpen(null)}
      />
      <FieldsManager open={managingFields} onClose={() => setManagingFields(false)} studioFields={studioFields} />
    </ScheduleProvider>
  );
}
