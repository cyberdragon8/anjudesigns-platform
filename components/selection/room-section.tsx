"use client";

import { BadgeCheck, Check, CircleDashed, Clock, Lock, MoreHorizontal, Plus, Truck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { addSuggestedSlots, chooseOption, setSlotQuantity, suggestRoomSlots } from "@/app/(app)/projects/selection-actions";
import { FormError, genericFailure } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { budgetUse } from "@/components/projects/budget-bar";
import { SaveTemplate } from "@/components/sourcing/save-template";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatMoney, formatPercent } from "@/lib/pricing/money";
import type { ColumnDef } from "@/lib/selection/columns";
import { itemFigures, itemStatus, parseQuantity, roomSums, spentAgainstBudget, statusLabels, type ItemStatus, type ItemView, type RoomView } from "@/lib/selection/view-model";
import { cn } from "@/lib/utils";
import { IconButton, quietLink, textAction, Thumb } from "./bits";
import { blankItem, ItemForm } from "./item-form";
import { rebalanceRoom } from "./rebalance-panel";
import { useSchedule } from "./schedule-context";

const statusIcons: Record<ItemStatus, typeof Check> = { not_chosen: CircleDashed, chosen: Check, locked: Lock, approved: BadgeCheck, ordered: Truck };

const menuItem = "min-h-9 px-2.5 pointer-coarse:min-h-11";

/** How many of an item, changed in place. Enter or leaving the box saves it, Escape puts it back. */
function QtyInput({ item }: { item: ItemView }) {
  const { projectId, change } = useSchedule();
  const [draft, setDraft] = useState(String(item.quantity));
  const commit = () => {
    const next = parseQuantity(draft);
    if (next == null) {
      setDraft(String(item.quantity));
      return void toast.error("Enter a quantity between 1 and 200");
    }
    setDraft(String(next));
    if (next !== item.quantity) change({ kind: "quantity", itemId: item.id, quantity: next }, () => setSlotQuantity(projectId, item.id, next));
  };
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={`Quantity of ${item.name}`}
      value={draft}
      maxLength={3}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(String(item.quantity));
      }}
      className="h-8 w-11 rounded-md border border-transparent bg-transparent text-center text-sm outline-none transition-colors hover:border-input focus:border-ring focus:bg-card focus:ring-3 focus:ring-ring/40 pointer-coarse:h-11 pointer-coarse:w-12 pointer-coarse:border-input"
    />
  );
}

// Where each column sits when the table is too narrow and every item becomes a two line row.
const narrowPlace: Record<string, string> = {
  image: "@max-[50rem]:col-start-1 @max-[50rem]:row-start-1 @max-[50rem]:self-start",
  item: "@max-[50rem]:col-span-3 @max-[50rem]:col-start-2 @max-[50rem]:row-start-1",
  price: "@max-[50rem]:col-start-5 @max-[50rem]:row-start-1 @max-[50rem]:self-start",
  options: "@max-[50rem]:col-span-2 @max-[50rem]:col-start-1 @max-[50rem]:row-start-2",
  qty: "@max-[50rem]:col-start-3 @max-[50rem]:row-start-2",
};
const cell = "px-2 py-2 align-middle @max-[50rem]:block @max-[50rem]:p-0";

function ItemRow({ item, columns }: { item: ItemView; columns: ColumnDef[] }) {
  const { projectId, change, openItem } = useSchedule();
  const f = itemFigures(item);
  const status = itemStatus(item);
  const StatusIcon = statusIcons[status];
  const chosen = f.chosen;
  const count = item.options.length;
  const action = chosen ? { text: "Change", label: `Change the product for ${item.name}`, find: false } : count ? { text: "Choose", label: `Choose a product for ${item.name}`, find: false } : { text: "Find Products", label: `Find products for ${item.name}`, find: true };

  const render = (key: string) => {
    switch (key) {
      case "image":
        return <Thumb src={chosen?.imageUrl ?? null} />;
      case "item":
        return (
          <div className="min-w-0">
            <p className="truncate font-medium">{item.name}</p>
            {chosen ? (
              <p className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{[chosen.title, chosen.supplierName, chosen.brand && chosen.brand !== chosen.supplierName ? chosen.brand : null, chosen.locked ? "locked" : null].filter(Boolean).join(", ")}</p>
            ) : (
              <p className="text-[13px] text-muted-foreground">{count ? "Nothing chosen yet" : "No products yet"}</p>
            )}
            {status === "locked" || status === "approved" || status === "ordered" ? (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-foreground/80 @[50rem]:hidden">
                <StatusIcon aria-hidden className="size-3 shrink-0" strokeWidth={1.8} />
                {statusLabels[status]}
              </p>
            ) : null}
            {chosen?.warning ? <p className="mt-0.5 text-xs font-medium text-destructive">{chosen.warning}</p> : null}
            {chosen?.late ? (
              <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                <Clock aria-hidden className="mt-px size-3 shrink-0" />
                <span>Arrives after the target date. {chosen.late}</span>
              </p>
            ) : null}
            {chosen?.fit ? (
              <p className={cn("mt-0.5 flex items-start gap-1 text-xs", chosen.fit.status === "will_not_fit" ? "text-destructive" : "text-muted-foreground")}>
                <TriangleAlert aria-hidden className="mt-px size-3 shrink-0" />
                <span>
                  {chosen.fit.text}{" "}
                  <Link href={`/projects/${projectId}/fit`} className="underline underline-offset-2">
                    Fit Check
                  </Link>
                </span>
              </p>
            ) : null}
          </div>
        );
      case "options":
        return (
          <button type="button" aria-label={`${count} ${count === 1 ? "Option" : "Options"}`} className={cn(textAction, "justify-center font-normal text-muted-foreground hover:text-foreground @[50rem]:min-w-8 @[50rem]:px-1")} onClick={() => openItem(item.id)}>
            <span className={cn(count ? "font-medium text-foreground" : "")}>{count}</span>
            <span className="@[50rem]:hidden">{count === 1 ? "Option" : "Options"}</span>
          </button>
        );
      case "qty":
        return (
          <span className="inline-flex items-center gap-1">
            <span aria-hidden className="text-xs text-muted-foreground @[50rem]:hidden">
              Qty
            </span>
            <QtyInput key={item.quantity} item={item} />
          </span>
        );
      case "price":
        return f.totalCents == null ? (
          <span className="text-muted-foreground">{chosen ? "No price" : ""}</span>
        ) : (
          <>
            <span className="block font-medium">{formatMoney(f.totalCents)}</span>
            {item.quantity > 1 ? <span className="block text-xs text-muted-foreground">{formatMoney(f.eachCents)} each</span> : null}
          </>
        );
      case "cost":
        return f.costCents == null ? null : (
          <>
            <span className="block">{formatMoney(f.costCents)}</span>
            {item.quantity > 1 ? <span className="block text-xs text-muted-foreground">{formatMoney(f.costEachCents)} each</span> : null}
          </>
        );
      case "margin":
        return f.marginCents == null ? null : (
          <>
            <span className="block">{formatMoney(f.marginCents)}</span>
            {f.marginBps != null ? <span className="block text-xs text-muted-foreground">{formatPercent(f.marginBps)}</span> : null}
          </>
        );
      case "status":
        return (
          <span className={cn("inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap", status === "not_chosen" ? "text-muted-foreground" : "text-foreground/85")}>
            <StatusIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
            {statusLabels[status]}
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <tr className="border-t border-border/60 transition-colors hover:bg-foreground/[0.02] @max-[50rem]:grid @max-[50rem]:grid-cols-[2.75rem_auto_auto_minmax(0,1fr)_auto] @max-[50rem]:items-center @max-[50rem]:gap-x-3 @max-[50rem]:gap-y-1 @max-[50rem]:px-4 @max-[50rem]:py-3 sm:@max-[50rem]:px-5">
      {columns.map((c, i) => (
        <td key={c.key} className={cn(cell, i === 0 && "@[50rem]:pl-5", c.align === "right" && "text-right", c.align === "center" && "@[50rem]:text-center", narrowPlace[c.key] ?? "@max-[50rem]:hidden")}>
          {render(c.key)}
        </td>
      ))}
      <td className={cn(cell, "text-right @[50rem]:pr-3 @max-[50rem]:col-span-2 @max-[50rem]:col-start-4 @max-[50rem]:row-start-2")}>
        <span className="inline-flex items-center justify-end gap-0.5">
          <button type="button" className={cn(textAction, "px-1.5 whitespace-nowrap")} aria-label={action.label} onClick={() => openItem(item.id, { find: action.find })}>
            {action.text}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<IconButton label={`More actions for ${item.name}`} />}>
              <MoreHorizontal aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem className={menuItem} onClick={() => openItem(item.id, { edit: true })}>
                Edit Item
              </DropdownMenuItem>
              {chosen ? (
                <DropdownMenuItem className={menuItem} onClick={() => change({ kind: "choose", itemId: item.id, optionId: chosen.id, locked: !chosen.locked }, () => chooseOption(projectId, item.id, chosen.id, !chosen.locked), chosen.locked ? "Unlocked" : "Locked")}>
                  {chosen.locked ? "Unlock" : "Lock This Choice"}
                </DropdownMenuItem>
              ) : null}
              {count ? (
                <DropdownMenuItem className={menuItem} onClick={() => openItem(item.id, { find: true })}>
                  Find More Products
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem className={menuItem} variant="destructive" onClick={() => openItem(item.id, { remove: true })}>
                Remove Item
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </td>
    </tr>
  );
}

type Idea = { name: string; quantity: number; searchTerms: string; on: boolean };

/** One room of the schedule: its totals against budget, its items as a table, and the room's own actions. */
export function RoomSection({ room, columns }: { room: RoomView; columns: ColumnDef[] }) {
  const { projectId, canSeeCosts, view, refresh } = useSchedule();
  const [adding, setAdding] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [template, setTemplate] = useState(false);

  const sums = roomSums(view, room);
  const spent = spentAgainstBudget(sums, view.gstInclusive);
  const use = budgetUse(spent, room.budgetCents);
  const late = room.items.filter((i) => i.options.some((o) => o.selected && o.late)).length;
  const empty = room.items.length === 0;
  const pdf = (copy: string) => `/api/projects/${projectId}/schedule-pdf?copy=${copy}&room=${room.id}`;

  async function suggest() {
    setError(null);
    setSuggesting(true);
    const result = await suggestRoomSlots(projectId, room.id).catch(() => null);
    setSuggesting(false);
    if (!result) return setError(genericFailure);
    if (!result.ok) return setError(result.formError);
    if (!result.suggestions.length) return setError("No further items to suggest for this room.");
    setIdeas(result.suggestions.map((s) => ({ ...s, on: true })));
  }

  async function addIdeas() {
    const chosen = (ideas ?? []).filter((i) => i.on).map(({ name, quantity, searchTerms }) => ({ name, quantity, searchTerms }));
    if (!chosen.length) return setError("Tick at least one item to add.");
    const result = await addSuggestedSlots(projectId, room.id, chosen).catch(() => null);
    if (!result?.ok) return setError(result?.formError ?? genericFailure);
    toast.success(result.added === 1 ? "1 item added" : `${result.added} items added`);
    setIdeas(null);
    refresh();
  }

  return (
    <section id={`room-${room.id}`} aria-label={room.name} className="scroll-mt-[calc(var(--tabs-top,0px)+var(--tabs-h,0px)+var(--schedule-bar,7rem)+0.75rem)] border-t border-border first:border-t-0">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-foreground/[0.025] py-2.5 pr-2 pl-4 sm:pl-5">
        <h2 className="min-w-0 truncate font-heading text-[1.3rem] leading-tight">{room.name}</h2>
        {empty && !adding && !ideas ? (
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            <span>Nothing listed yet.</span>
            <button type="button" className={textAction} aria-label={`Add an item to ${room.name}`} onClick={() => setAdding(true)}>
              Add an Item
            </button>
            <button type="button" className={textAction} aria-label={`Suggest items for ${room.name}`} disabled={suggesting} onClick={suggest}>
              {suggesting ? "Suggesting" : "Suggest Items for This Room"}
            </button>
          </p>
        ) : null}
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-1">
          {late ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock aria-hidden className="size-3.5" />
              {late === 1 ? "1 item arrives after the target date" : `${late} items arrive after the target date`}
            </span>
          ) : null}
          {canSeeCosts && sums.units ? <span className="text-xs whitespace-nowrap text-muted-foreground">Margin {formatMoney(sums.marginCents)}</span> : null}
          {empty && room.budgetCents == null ? null : (
            <span className="grid min-w-0 gap-1">
              <span className={cn("truncate text-[13px]", use.over ? "font-medium text-destructive" : "text-muted-foreground")}>{empty ? `Budget ${formatMoney(room.budgetCents)}` : use.text}</span>
              {!empty && use.share != null ? (
                <span aria-hidden className="block h-[3px] w-full min-w-36 overflow-hidden rounded-full bg-foreground/10">
                  <span className={cn("block h-full rounded-full transition-[width] duration-300", use.over ? "bg-destructive" : "bg-foreground/70")} style={{ width: `${use.share}%` }} />
                </span>
              ) : null}
            </span>
          )}
          <span className="inline-flex items-center gap-0.5">
            {empty ? null : (
              <button type="button" className={cn(textAction, "px-1.5 whitespace-nowrap")} aria-label={`Add an item to ${room.name}`} onClick={() => setAdding(true)}>
                <Plus aria-hidden className="size-3.5" />
                Add an Item
              </button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger render={<IconButton label={`${room.name} actions`} />}>
                <MoreHorizontal aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem className={menuItem} onClick={() => setAdding(true)}>
                  Add an Item
                </DropdownMenuItem>
                <DropdownMenuItem className={menuItem} disabled={suggesting} onClick={suggest}>
                  Suggest Items for This Room
                </DropdownMenuItem>
                {use.over ? (
                  <DropdownMenuItem className={menuItem} onClick={() => rebalanceRoom(room.id)}>
                    Rebalance This Room
                  </DropdownMenuItem>
                ) : null}
                {empty ? null : (
                  <DropdownMenuItem className={menuItem} onClick={() => setTemplate(true)}>
                    Save as a Template
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className={menuItem} render={<Link href={`/projects/${projectId}/fit`} />}>
                  Fit Check
                </DropdownMenuItem>
                {sums.chosen ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="px-2.5">Download {room.name} Schedule</DropdownMenuLabel>
                      <DropdownMenuItem className={menuItem} render={<a href={pdf("client")} download />}>
                        Client Copy
                      </DropdownMenuItem>
                      {canSeeCosts ? (
                        <DropdownMenuItem className={menuItem} render={<a href={pdf("studio")} download />}>
                          Studio Copy
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem className={menuItem} render={<a href={pdf("trade")} download />}>
                        Trade Copy
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </div>
      </header>

      {empty ? null : (
        <table className="w-full table-fixed text-sm @max-[50rem]:block">
          <colgroup className="@max-[50rem]:hidden">
            {columns.map((c) => (
              <col key={c.key} style={c.width ? { width: `${c.width}rem` } : undefined} />
            ))}
            <col style={{ width: "9.25rem" }} />
          </colgroup>
          <thead className="@max-[50rem]:sr-only">
            <tr className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              {columns.map((c, i) => (
                <th key={c.key} scope="col" className={cn("px-2 pt-2.5 pb-1.5 font-semibold", i === 0 && "pl-5", c.align === "right" ? "text-right" : c.align === "center" ? "text-center" : "text-left")}>
                  {c.hideLabel ? <span className="sr-only">{c.label}</span> : c.label}
                </th>
              ))}
              <th scope="col" className="px-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="@max-[50rem]:block">
            {room.items.map((item) => (
              <ItemRow key={item.id} item={item} columns={columns} />
            ))}
          </tbody>
        </table>
      )}

      {adding || ideas || error ? (
        <div className="grid gap-4 border-t border-border/60 px-4 py-4 sm:px-5">
          {ideas ? (
            <fieldset className="grid gap-3">
              <legend className="mb-2 flex items-center gap-2 text-sm font-semibold">
                Suggested for {room.name} <HelpTip tip="schedule.suggest" />
              </legend>
              <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {ideas.map((idea, i) => (
                  <li key={idea.name}>
                    <label className="flex min-h-9 items-center gap-3 text-sm pointer-coarse:min-h-11">
                      <input type="checkbox" className="size-4 accent-[var(--foreground)]" checked={idea.on} onChange={() => setIdeas((list) => list!.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} />
                      <span>
                        {idea.name}
                        {idea.quantity > 1 ? `, quantity ${idea.quantity}` : ""}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-4">
                <Button type="button" onClick={addIdeas}>
                  Add Ticked Items
                </Button>
                <button type="button" className={quietLink} onClick={() => setIdeas(null)}>
                  Cancel
                </button>
              </div>
            </fieldset>
          ) : null}
          <FormError message={error} />
          {adding ? <ItemForm projectId={projectId} roomId={room.id} slotId={null} initial={blankItem} canSeeCosts={canSeeCosts} onDone={() => setAdding(false)} /> : null}
        </div>
      ) : null}

      {template ? <SaveTemplate source={{ kind: "room", projectId, roomId: room.id }} suggestedName={room.name} label={`Save ${room.name} as a Template`} control={{ open: template, onOpenChange: setTemplate }} /> : null}
    </section>
  );
}
