import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { formatMoney } from "@/lib/pricing/money";
import type { RoomSchemeSummary } from "@/lib/schemes/queries";
import { cn } from "@/lib/utils";

type Room = { id: string; name: string; budgetCents: number | null };

// Rooms without schemes are folded away once there are this many, as long as there is something else to show.
const FOLD_AFTER = 6;

const caption = "font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";
const focus = "outline-none focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground/60";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What the room's schemes cost against its budget, in plain figures. */
function Figures({ room, summary }: { room: Room; summary: RoomSchemeSummary }) {
  if (summary.state === "chosen" && summary.chosen) {
    const spent = summary.chosen.againstBudgetCents;
    const over = room.budgetCents != null && spent > room.budgetCents;
    return (
      <span className="block text-sm">
        <span className="font-medium text-foreground">{formatMoney(summary.chosen.sellCents)}</span>
        {room.budgetCents != null ? (
          <span className={over ? "font-medium text-destructive" : "text-muted-foreground"}>
            {" "}
            {over ? `${formatMoney(spent - room.budgetCents)} over the ${formatMoney(room.budgetCents)} budget` : `of a ${formatMoney(room.budgetCents)} budget`}
          </span>
        ) : null}
      </span>
    );
  }
  if (summary.state !== "ready" || !summary.schemes.length) return null;
  const prices = summary.schemes.map((s) => s.sellCents);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return (
    <span className="block text-sm">
      <span className="font-medium text-foreground">{low === high ? formatMoney(low) : `${formatMoney(low)} to ${formatMoney(high)}`}</span>
      {room.budgetCents != null ? <span className="text-muted-foreground"> against a {formatMoney(room.budgetCents)} budget</span> : null}
    </span>
  );
}

/** A room that has schemes: its name, what exists, small pictures of the schemes, the figures and where to go next. */
function SchemeRow({ base, room, summary }: { base: string; room: Room; summary: RoomSchemeSummary }) {
  const status =
    summary.state === "chosen"
      ? `Scheme chosen: ${summary.chosen?.name}`
      : summary.state === "proposing"
        ? "Schemes are being prepared"
        : `${plural(summary.ready, "scheme", "schemes")} to ${summary.ready === 1 ? "review" : "compare"}`;
  const action = summary.state === "chosen" ? "View Chosen Scheme" : summary.state === "proposing" ? "View Progress" : summary.ready === 1 ? "Review Scheme" : "Compare Schemes";
  return (
    <li>
      <Link
        href={`${base}/rooms/${room.id}/schemes`}
        className={cn("group grid items-center gap-x-6 gap-y-2.5 px-6 py-4 transition-colors hover:bg-muted/40 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-8 lg:grid-cols-[minmax(0,1fr)_9.5rem_minmax(0,1.15fr)_auto]", focus)}
      >
        <span className="min-w-0 sm:col-start-1">
          <span className="block truncate text-[15px] font-medium">{room.name}</span>
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">{status}</span>
        </span>
        <span aria-hidden className="flex gap-1.5 max-lg:empty:hidden sm:col-start-2 sm:row-span-3 sm:row-start-1 sm:justify-end lg:col-start-auto lg:row-span-1 lg:row-start-auto lg:justify-start">
          {summary.schemes.map((s) =>
            s.image ? (
              <span key={s.id} className="size-11 overflow-hidden rounded-lg bg-white ring-1 ring-foreground/[0.08]">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private render or a supplier's product picture */}
                <img src={s.image} alt="" loading="lazy" className="h-full w-full object-cover" />
              </span>
            ) : null,
          )}
        </span>
        <span className="min-w-0 max-lg:empty:hidden sm:col-start-1 lg:col-start-auto">
          <Figures room={room} summary={summary} />
        </span>
        <span className="inline-flex min-h-6 items-center gap-1.5 text-sm font-medium underline-offset-4 group-hover:underline sm:col-start-1 lg:col-start-auto lg:justify-self-end">
          {action}
          <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  );
}

/** A room with no schemes yet: only its name and the one thing to do. */
function QuietRow({ base, room, summary }: { base: string; room: Room; summary?: RoomSchemeSummary }) {
  return (
    <li>
      <Link href={`${base}/rooms/${room.id}/schemes`} className={cn("group flex min-h-11 items-center justify-between gap-4 border-b border-border/60 px-1 py-2 transition-colors hover:border-foreground/30", focus)}>
        <span className="min-w-0 truncate text-[14.5px]">
          {room.name}
          {summary?.state === "failed" ? <span className="text-muted-foreground">, last try was not made</span> : null}
        </span>
        <span className="shrink-0 text-[13px] text-muted-foreground underline-offset-4 transition-colors group-hover:text-foreground group-hover:underline">{summary?.state === "failed" ? "Try Again" : "Create Schemes"}</span>
      </Link>
    </li>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <li>
      <h3 className={cn(caption, "px-6 pb-1 pt-5 sm:px-8")}>
        {title} <span className="font-normal tracking-normal">{count}</span>
      </h3>
      {children}
    </li>
  );
}

/**
 * Where every room is up to with its schemes. Rooms waiting on a decision come first, then rooms with a scheme
 * chosen, then rooms with none, which stay quiet and fold away when there are many. A line of plain figures and a
 * slim bar above the list say how far the project has come.
 */
export function RoomSchemeList({ base, rooms, summaries, projectBudgetCents }: { base: string; rooms: Room[]; summaries: Record<string, RoomSchemeSummary>; projectBudgetCents: number | null }) {
  const stateOf = (r: Room) => summaries[r.id]?.state;
  const deciding = rooms.filter((r) => stateOf(r) === "ready" || stateOf(r) === "proposing");
  const chosen = rooms.filter((r) => stateOf(r) === "chosen");
  const without = rooms.filter((r) => !stateOf(r) || stateOf(r) === "failed");
  const withSchemes = deciding.length + chosen.length;
  const chosenTotal = chosen.reduce((sum, r) => sum + (summaries[r.id].chosen?.againstBudgetCents ?? 0), 0);
  const overProject = projectBudgetCents != null && chosenTotal > projectBudgetCents;
  const share = (n: number) => `${rooms.length ? (n / rooms.length) * 100 : 0}%`;
  const fold = without.length > FOLD_AFTER && withSchemes > 0;

  const quiet = (
    <ul className="grid gap-x-10 px-5 pb-5 sm:grid-cols-2 sm:px-7 xl:grid-cols-3">
      {without.map((r) => (
        <QuietRow key={r.id} base={base} room={r} summary={summaries[r.id]} />
      ))}
    </ul>
  );

  return (
    <div>
      <div className="px-6 pb-1 pt-5 sm:px-8">
        <p className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 text-[15px]">
          <span>
            <span className="font-medium">
              {withSchemes} of {plural(rooms.length, "room", "rooms")} {withSchemes === 1 ? "has" : "have"} schemes.
            </span>{" "}
            <span className="text-muted-foreground">{chosen.length} chosen.</span>
          </span>
          {chosen.length ? (
            <span className="text-sm text-muted-foreground">
              Chosen so far: <span className={cn("font-medium", overProject ? "text-destructive" : "text-foreground")}>{formatMoney(chosenTotal)}</span>
              {projectBudgetCents != null ? ` of the ${formatMoney(projectBudgetCents)} project budget` : ""}
            </span>
          ) : null}
        </p>
        {/* Chosen rooms in full ink, rooms still deciding in a lighter ink, the rest left empty. */}
        <div aria-hidden className="mt-3 flex h-1 overflow-hidden rounded-full bg-muted">
          <div className="bg-foreground" style={{ width: share(chosen.length) }} />
          <div className="bg-foreground/35" style={{ width: share(deciding.length) }} />
        </div>
      </div>

      <ul aria-label="Room schemes" className="mt-1">
        {deciding.length ? (
          <Group title="Ready to Choose" count={deciding.length}>
            <ul className="divide-y divide-border/70">
              {deciding.map((r) => (
                <SchemeRow key={r.id} base={base} room={r} summary={summaries[r.id]} />
              ))}
            </ul>
          </Group>
        ) : null}
        {chosen.length ? (
          <Group title="Chosen" count={chosen.length}>
            <ul className="divide-y divide-border/70">
              {chosen.map((r) => (
                <SchemeRow key={r.id} base={base} room={r} summary={summaries[r.id]} />
              ))}
            </ul>
          </Group>
        ) : null}
        {without.length ? (
          fold ? (
            <li className="mt-2 border-t border-border/70">
              <details className="group/fold">
                <summary className={cn("flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-6 py-3 transition-colors hover:bg-muted/40 sm:px-8 [&::-webkit-details-marker]:hidden", focus)}>
                  <span className="text-[15px] font-medium">{without.length} Rooms Without Schemes</span>
                  <span className="text-sm font-medium underline underline-offset-4">
                    <span className="group-open/fold:hidden">Show</span>
                    <span className="hidden group-open/fold:inline">Hide</span>
                  </span>
                </summary>
                <div className="pt-1">{quiet}</div>
              </details>
            </li>
          ) : withSchemes ? (
            <Group title="Without Schemes" count={without.length}>
              <div className="pt-1">{quiet}</div>
            </Group>
          ) : (
            <li className="pt-3">{quiet}</li>
          )
        ) : null}
      </ul>
    </div>
  );
}
