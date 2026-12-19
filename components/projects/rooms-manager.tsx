"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useRef, useState, type KeyboardEvent } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { deleteRoom, saveRoom } from "@/app/(app)/projects/actions";
import { applyServerErrors, FormError, genericFailure, TextAreaField, TextField } from "@/components/form/field";
import { BudgetBar, type BudgetUse } from "@/components/projects/budget-bar";
import { formActions, formBox, iconAction, iconActionDanger, secondAction } from "@/components/projects/workspace/ui";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";
import { roomSchema, type RoomInput } from "@/lib/validation/projects";

// spend: what is selected for the room against its budget, when there is something to show.
export type RoomRow = { id: string; name: string; type: string | null; dimensions: string | null; budget: string; notes: string | null; values: RoomInput; spend?: BudgetUse | null; budgetCents?: number | null; selectedCents?: number };

const empty: RoomInput = { name: "", type: "", length: "", width: "", height: "", budget: "", notes: "" };

function RoomForm({ projectId, roomId, initial, onDone }: { projectId: string; roomId: string | null; initial: RoomInput; onDone: () => void }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RoomInput>({ resolver: zodResolver(roomSchema), mode: "onTouched", defaultValues: initial });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await saveRoom(projectId, roomId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<RoomInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      toast.success(roomId ? "Room saved" : "Room added");
      router.refresh();
      onDone();
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label={roomId ? "Edit room" : "Add room"} className={cn(formBox, "gap-1")}>
        <div className="grid gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <TextField<RoomInput> name="name" label="Room Name" maxLength={80} placeholder="For example, Living Room" autoComplete="off" autoFocus />
          <TextField<RoomInput> name="type" label="Room Type" maxLength={60} placeholder="For example, Living" autoComplete="off" />
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
          <TextField<RoomInput> name="length" label="Length (m)" tip="room.dimensions" inputMode="decimal" autoComplete="off" />
          <TextField<RoomInput> name="width" label="Width (m)" inputMode="decimal" autoComplete="off" />
          <TextField<RoomInput> name="height" label="Ceiling Height (m)" inputMode="decimal" autoComplete="off" />
          <TextField<RoomInput> name="budget" label="Room Budget (AUD)" tip="room.budget" inputMode="decimal" before="$" format="dollars" autoComplete="off" />
        </div>
        <TextAreaField<RoomInput> name="notes" label="Notes" rows={2} />
        <FormError message={formError} />
        <div className={formActions}>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : roomId ? "Save Room" : "Add Room"}
          </Button>
          <button type="button" className={secondAction} onClick={onDone}>
            Cancel
          </button>
        </div>
      </form>
    </FormProvider>
  );
}

/**
 * One value of a room that can be changed in place: click it, type, then Enter (or click away) saves and Escape
 * leaves it as it was. The rest of the room is sent unchanged, so the same save and checks are used as the form.
 */
function InlineCell({ projectId, room, field, label, display, align, suffix, inputMode }: { projectId: string; room: RoomRow; field: "name" | "type" | "length" | "width" | "budget"; label: string; display: string; align?: "right"; suffix?: string; inputMode?: "decimal" }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(room.values[field]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  const save = async () => {
    if (done.current) return;
    done.current = true;
    if (value.trim() === room.values[field].trim()) return setEditing(false);
    setBusy(true);
    const result = await saveRoom(projectId, room.id, { ...room.values, [field]: value }).catch(() => null);
    setBusy(false);
    if (!result) {
      done.current = false;
      return setError(genericFailure);
    }
    if (!result.ok) {
      done.current = false;
      return setError("fieldErrors" in result ? (Object.values(result.fieldErrors).flat()[0] ?? "Check the value") : result.formError);
    }
    setError(null);
    setEditing(false);
    toast.success(`${label} saved`);
    router.refresh();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void save();
    } else if (e.key === "Escape") {
      setValue(room.values[field]);
      setError(null);
      setEditing(false);
    }
  };

  if (!editing) {
    return (
      <button
        type="button"
        aria-label={`${label} for ${room.name}: ${display}. Change`}
        onClick={() => {
          done.current = false;
          setValue(room.values[field]);
          setEditing(true);
        }}
        className={cn("-mx-1.5 block w-[calc(100%+0.75rem)] min-w-0 cursor-text truncate rounded-md px-1.5 py-1 text-left transition-colors hover:bg-muted", align === "right" && "text-right")}
      >
        {display}
      </button>
    );
  }
  return (
    <span className="grid gap-1">
      <span className="flex items-center gap-1">
        <input
          autoFocus
          aria-label={`${label} for ${room.name}`}
          value={value}
          disabled={busy}
          inputMode={inputMode}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => void save()}
          aria-invalid={error ? true : undefined}
          className={cn("h-9 w-full min-w-0 rounded-md border border-input bg-card px-2 text-sm aria-invalid:border-destructive", align === "right" && "text-right")}
        />
        {suffix ? <span className="text-[13px] text-muted-foreground">{suffix}</span> : null}
      </span>
      {error ? (
        <span role="alert" className="text-[12px] font-medium text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}

export function RoomsManager({ projectId, rooms }: { projectId: string; rooms: RoomRow[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  async function remove(roomId: string) {
    const result = await deleteRoom(projectId, roomId).catch(() => null);
    if (!result?.ok) return void toast.error("The room could not be removed. Try again.");
    toast.success("Room removed");
    setConfirming(null);
    router.refresh();
  }

  // Columns on wide screens: the room, its size, what is selected against its budget, the budget, the actions.
  const columns = "sm:grid sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.5fr)_7rem_5.5rem] sm:items-center sm:gap-x-5";

  return (
    <div>
      <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2">
        <p className="text-sm text-muted-foreground">
          {rooms.length === 0 ? "No rooms yet. Add each room you are designing." : `${rooms.length} ${rooms.length === 1 ? "room" : "rooms"}. Click a name, size or budget to change it.`}
        </p>
        {editing !== "new" ? (
          <Button type="button" data-guide="rooms.add" onClick={() => setEditing("new")}>
            <Plus aria-hidden className="size-4" />
            Add a Room
          </Button>
        ) : null}
      </div>
      {editing === "new" ? (
        <div className="border-t border-border/70 px-5 py-4">
          <RoomForm projectId={projectId} roomId={null} initial={empty} onDone={() => setEditing(null)} />
        </div>
      ) : null}
      {rooms.length > 0 ? (
        <>
          <div aria-hidden className={cn("hidden border-t border-border/70 px-5 py-2 text-[12.5px] font-medium text-muted-foreground", columns)}>
            <span>Room</span>
            <span>Size</span>
            <span>Selected</span>
            <span className="text-right">Budget</span>
            <span />
          </div>
          <ul className="divide-y divide-border/70 border-t border-border/70">
            {rooms.map((room) => (
              <li key={room.id} className="px-5 py-2.5">
                {editing === room.id ? (
                  <div className="py-1.5">
                    <RoomForm projectId={projectId} roomId={room.id} initial={room.values} onDone={() => setEditing(null)} />
                  </div>
                ) : (
                  <div className={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1", columns)}>
                    <div className="min-w-0">
                      <InlineCell projectId={projectId} room={room} field="name" label="Room Name" display={room.name} />
                      <span className="block text-[13px] text-muted-foreground">
                        <InlineCell projectId={projectId} room={room} field="type" label="Room Type" display={room.type || "Add a type"} />
                      </span>
                    </div>
                    <div className="col-start-1 grid min-w-0 grid-cols-2 gap-1 text-[13px] text-muted-foreground sm:col-start-auto" title={room.notes ?? undefined}>
                      <InlineCell projectId={projectId} room={room} field="length" label="Length" display={room.values.length ? `${room.values.length} m long` : "Add length"} suffix="m" inputMode="decimal" />
                      <InlineCell projectId={projectId} room={room} field="width" label="Width" display={room.values.width ? `${room.values.width} m wide` : "Add width"} suffix="m" inputMode="decimal" />
                    </div>
                    <div className="col-start-1 min-w-0 sm:col-start-auto">{room.spend ? <BudgetBar use={room.spend} className="gap-1 [&>p]:text-[13px]" barClassName="h-1" /> : <span className="text-[13px] text-muted-foreground">Nothing selected yet</span>}</div>
                    <div className="col-start-2 row-start-1 text-right font-medium tabular-nums sm:col-start-auto sm:row-start-auto">
                      <InlineCell projectId={projectId} room={room} field="budget" label="Room Budget" display={room.budget} align="right" inputMode="decimal" />
                    </div>
                    <div className="col-span-2 flex items-center gap-1 sm:col-span-1 sm:justify-end">
                      {confirming === room.id ? (
                        <>
                          <button type="button" className="inline-flex h-9 items-center rounded-md bg-destructive px-3.5 text-sm font-medium whitespace-nowrap text-white transition-opacity hover:opacity-90 pointer-coarse:h-11 dark:text-[#1c1a18]" onClick={() => remove(room.id)}>
                            Confirm Remove
                          </button>
                          <button type="button" className={secondAction} onClick={() => setConfirming(null)}>
                            Keep
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" title="Edit" className={iconAction} aria-label={`Edit ${room.name}`} onClick={() => setEditing(room.id)}>
                            <Pencil aria-hidden className="size-4" strokeWidth={1.7} />
                          </button>
                          <button type="button" title="Remove" className={iconActionDanger} aria-label={`Remove ${room.name}`} onClick={() => setConfirming(room.id)}>
                            <Trash2 aria-hidden className="size-4" strokeWidth={1.7} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {rooms.length > 1 ? (
            <div className={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-t border-border bg-muted/40 px-5 py-3 text-sm font-medium", columns)}>
              <span>Total, {rooms.length} rooms</span>
              <span className="hidden sm:block" />
              <span className="text-[13px] text-muted-foreground">{formatMoney(rooms.reduce((n, r) => n + (r.selectedCents ?? 0), 0))} selected</span>
              <span className="text-right">{formatMoney(rooms.reduce((n, r) => n + (r.budgetCents ?? 0), 0))}</span>
              <span className="hidden sm:block" />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
