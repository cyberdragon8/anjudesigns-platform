"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { deleteRoom, saveRoom } from "@/app/(app)/projects/actions";
import { applyServerErrors, FormError, genericFailure, TextAreaField, TextField } from "@/components/form/field";
import { BudgetBar, type BudgetUse } from "@/components/projects/budget-bar";
import { formActions, formBox, iconAction, iconActionDanger, secondAction } from "@/components/projects/workspace/ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { roomSchema, type RoomInput } from "@/lib/validation/projects";

// spend: what is selected for the room against its budget, when there is something to show.
export type RoomRow = { id: string; name: string; type: string | null; dimensions: string | null; budget: string; notes: string | null; values: RoomInput; spend?: BudgetUse | null };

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
          <TextField<RoomInput> name="budget" label="Room Budget (AUD)" tip="room.budget" inputMode="decimal" autoComplete="off" />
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
          {rooms.length === 0 ? "No rooms yet. Add each room or space you are designing so you can budget and present them one by one." : `${rooms.length} ${rooms.length === 1 ? "room" : "rooms"} in this project`}
        </p>
        {editing !== "new" ? (
          <Button type="button" variant="outline" data-guide="rooms.add" onClick={() => setEditing("new")}>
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
          <div aria-hidden className={cn("hidden border-t border-border/70 px-5 py-2 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground", columns)}>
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
                    <p className="min-w-0">
                      <span className="block truncate font-medium">{room.name}</span>
                      {room.type ? <span className="block truncate text-[13px] text-muted-foreground">{room.type}</span> : null}
                    </p>
                    <p className="col-start-1 min-w-0 text-[13px] text-muted-foreground sm:col-start-auto" title={room.notes ?? undefined}>
                      <span className="block truncate">{room.dimensions ?? "No dimensions yet"}</span>
                      {room.notes ? <span className="block truncate">{room.notes}</span> : null}
                    </p>
                    <div className="col-start-1 min-w-0 sm:col-start-auto">{room.spend ? <BudgetBar use={room.spend} className="gap-1 [&>p]:text-[13px]" barClassName="h-1" /> : <span className="text-[13px] text-muted-foreground">Nothing selected yet</span>}</div>
                    <p className="col-start-2 row-start-1 text-right font-medium tabular-nums sm:col-start-auto sm:row-start-auto">{room.budget}</p>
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
        </>
      ) : null}
    </div>
  );
}
