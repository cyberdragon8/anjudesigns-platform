"use client";

import { Settings2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { numberItems } from "@/app/(app)/projects/[projectId]/schedule/actions";
import { findOptions } from "@/app/(app)/projects/selection-actions";
import { genericFailure } from "@/components/form/field";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { FieldDef } from "@/lib/selection/custom-fields";
import { filterCount, groupLabels, groupLines, initialView, presetConfig, viewColumns, type SavedView, type ViewConfig } from "@/lib/selection/views";
import { applyChange, findItem, itemLines, scheduleSums, spentAgainstBudget, sumLines, type ScheduleChange, type ScheduleView } from "@/lib/selection/view-model";
import { cn } from "@/lib/utils";
import { IconButton } from "./bits";
import { FieldsManager, type StudioFieldRow } from "./fields-manager";
import { GroupSection } from "./group-section";
import { OptionsDrawer } from "./options-drawer";
import { RoomRail, RoomStrip, useActiveRoom, useRailCollapsed, type NavRoom } from "./room-nav";
import { ScheduleProvider, type ActionResult, type DrawerTab, type ScheduleContextValue } from "./schedule-context";
import { SummaryBar } from "./summary-bar";
import { ViewControls } from "./view-controls";

type Open = { itemId: string; tab: DrawerTab; removing: boolean; opened: number };
const groupNavLabels = { room: "Rooms", supplier: "Suppliers", category: "Categories", status: "Statuses", revision: "Revisions" } as const;
const menuItem = "min-h-9 px-2.5 pointer-coarse:min-h-11";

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
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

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

  // The bar's height sets where the room list sticks and where a room stops when it is jumped to.
  useEffect(() => {
    const el = bar.current;
    const host = root.current;
    if (!el || !host) return;
    const set = () => host.style.setProperty("--schedule-bar", `${el.offsetHeight}px`);
    set();
    const observer = new ResizeObserver(set);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const sums = useMemo(() => scheduleSums(view), [view]);
  const groups = useMemo(() => groupLines(view, config), [view, config]);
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
  const context = useMemo<ScheduleContextValue>(() => ({ projectId: view.projectId, canSeeCosts, view, fields, scheduleType: config.scheduleType, change, openItem, refresh }), [view, canSeeCosts, fields, config.scheduleType, change, openItem, refresh]);
  const many = navRooms.length > 1;
  const narrowed = config.scheduleType !== "all" || filterCount(config.filters) > 0;
  const uncoded = itemLines(view).filter((l) => !l.item.docCode).length;
  const navLabel = groupNavLabels[config.groupBy];

  return (
    <ScheduleProvider value={context}>
      <div ref={root}>
        {/* The figures, and on smaller screens the row of rooms, stay under the project tabs while the schedule scrolls.
            The list of rooms down the side only appears from 1400 pixels wide, where it leaves the table room for every column. */}
        <div ref={bar} className="sticky top-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+1px)] z-10 -mx-5 border-b border-border/80 bg-background/95 px-5 pt-3 pb-3 backdrop-blur-md sm:-mx-10 sm:px-10 xl:-mx-14 xl:px-14">
          <SummaryBar view={view} sums={sums} canSeeCosts={canSeeCosts} />
          {many ? (
            <div className="mt-2.5 min-[1400px]:hidden">
              <RoomStrip rooms={navRooms} active={active} label={navLabel} jumpLabel={config.groupBy === "room" ? "Jump to Room" : `Jump to ${groupLabels[config.groupBy]}`} />
            </div>
          ) : null}
        </div>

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
            <ViewControls config={config} onConfig={setConfig} views={views} activeViewId={activeViewId} onActiveView={setActiveViewId}>
              <DropdownMenu>
                <DropdownMenuTrigger render={<IconButton label="Schedule Tools" className="size-9" />}>
                  <Settings2 aria-hidden />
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

            <div className={cn("mt-3 grid items-start gap-x-5", many && (collapsed ? "min-[1400px]:grid-cols-[2.75rem_minmax(0,1fr)]" : "min-[1400px]:grid-cols-[11.5rem_minmax(0,1fr)]"))}>
              {many ? (
                <div className="sticky top-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+1px+var(--schedule-bar,7rem)+0.75rem)] flex max-h-[calc(100dvh-var(--tabs-top,0px)-var(--tabs-h,0px)-var(--schedule-bar,7rem)-1.5rem)] max-[1399px]:hidden">
                  <RoomRail rooms={navRooms} active={active} collapsed={collapsed} onCollapsed={setCollapsed} label={navLabel} />
                </div>
              ) : null}
              {groups.length ? (
                <div className="@container min-w-0 overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
                  {groups.map((group) => (
                    <GroupSection key={group.key} group={group} columns={columns} layout={config.layout} narrowed={narrowed} />
                  ))}
                </div>
              ) : (
                <p className="py-6 text-muted-foreground">Nothing on the schedule matches this view. Clear the filters or choose another schedule.</p>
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
