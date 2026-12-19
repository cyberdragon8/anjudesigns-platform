"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { findOptions } from "@/app/(app)/projects/selection-actions";
import { genericFailure } from "@/components/form/field";
import { resolveColumns, scheduleColumns } from "@/lib/selection/columns";
import { applyChange, findItem, roomSums, scheduleSums, spentAgainstBudget, type ScheduleChange, type ScheduleView } from "@/lib/selection/view-model";
import { cn } from "@/lib/utils";
import { OptionsDrawer } from "./options-drawer";
import { RoomRail, RoomStrip, useActiveRoom, useRailCollapsed, type NavRoom } from "./room-nav";
import { RoomSection } from "./room-section";
import { ScheduleProvider, type ActionResult, type ScheduleContextValue } from "./schedule-context";
import { SummaryBar } from "./summary-bar";

type Open = { itemId: string; editing: boolean; removing: boolean; opened: number };

/**
 * The Selections page: a band of project figures that stays in view, a list of rooms to move between, and each
 * room's items as a schedule table. Selecting, locking and changing a quantity show at once and are then confirmed
 * by the server.
 */
export function ScheduleWorkspace({ view: saved, canSeeCosts }: { view: ScheduleView; canSeeCosts: boolean }) {
  const router = useRouter();
  const [view, applyOptimistic] = useOptimistic(saved, applyChange);
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState<Open | null>(null);
  const [finding, setFinding] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ itemId: string; text: string } | null>(null);
  const [collapsed, setCollapsed] = useRailCollapsed();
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
      setOpen((prev) => ({ itemId, editing: Boolean(how?.edit), removing: Boolean(how?.remove), opened: (prev?.opened ?? 0) + 1 }));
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
  const navRooms = useMemo<NavRoom[]>(
    () =>
      view.rooms.map((room) => {
        const s = roomSums(view, room);
        return { id: room.id, name: room.name, spentCents: spentAgainstBudget(s, view.gstInclusive), budgetCents: room.budgetCents, items: s.items, chosen: s.chosen };
      }),
    [view],
  );
  const active = useActiveRoom(navRooms.map((r) => r.id));
  const columns = useMemo(() => resolveColumns(scheduleColumns.all, { canSeeCosts, fields: [] }), [canSeeCosts]);
  const current = findItem(view, open?.itemId ?? null);
  const context = useMemo<ScheduleContextValue>(() => ({ projectId: view.projectId, canSeeCosts, view, change, openItem, refresh }), [view, canSeeCosts, change, openItem, refresh]);
  const many = view.rooms.length > 1;

  return (
    <ScheduleProvider value={context}>
      <div ref={root}>
        {/* The figures, and on smaller screens the row of rooms, stay under the project tabs while the schedule scrolls. */}
        <div ref={bar} className="sticky top-[calc(var(--tabs-top,0px)+var(--tabs-h,0px))] z-10 -mx-5 border-b border-border/80 bg-background/95 px-5 pt-3 pb-3 backdrop-blur-md sm:-mx-10 sm:px-10 xl:-mx-14 xl:px-14">
          <SummaryBar view={view} sums={sums} canSeeCosts={canSeeCosts} />
          {many ? (
            <div className="mt-2.5 xl:hidden">
              <RoomStrip rooms={navRooms} active={active} />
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
          <div className={cn("mt-5 grid items-start gap-x-5", many && (collapsed ? "xl:grid-cols-[2.75rem_minmax(0,1fr)]" : "xl:grid-cols-[11.5rem_minmax(0,1fr)]"))}>
            {many ? (
              <div className="sticky top-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+var(--schedule-bar,7rem)+0.75rem)] flex max-h-[calc(100dvh-var(--tabs-top,0px)-var(--tabs-h,0px)-var(--schedule-bar,7rem)-1.5rem)] max-xl:hidden">
                <RoomRail rooms={navRooms} active={active} collapsed={collapsed} onCollapsed={setCollapsed} />
              </div>
            ) : null}
            <div className="@container min-w-0 overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
              {view.rooms.map((room) => (
                <RoomSection key={room.id} room={room} columns={columns} />
              ))}
            </div>
          </div>
        )}
      </div>

      <OptionsDrawer
        key={open ? `${open.itemId}:${open.opened}` : "closed"}
        room={current?.room ?? null}
        item={open ? (current?.item ?? null) : null}
        finding={Boolean(open && finding === open.itemId)}
        notice={open && notice?.itemId === open.itemId ? notice.text : null}
        editing={Boolean(open?.editing)}
        removing={Boolean(open?.removing)}
        onEditing={(editing) => setOpen((prev) => (prev ? { ...prev, editing } : prev))}
        onFind={() => (open ? void find(open.itemId) : undefined)}
        onClose={() => setOpen(null)}
      />
    </ScheduleProvider>
  );
}
