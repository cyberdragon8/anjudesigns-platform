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
import { Button } from "@/components/ui/button";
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
      <form onSubmit={onSubmit} noValidate aria-label={roomId ? "Edit room" : "Add room"} className="grid gap-5 rounded-2xl bg-background p-6 ring-1 ring-foreground/[0.06]">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField<RoomInput> name="name" label="Room Name" maxLength={80} placeholder="For example, Living Room" autoComplete="off" autoFocus />
          <TextField<RoomInput> name="type" label="Room Type" maxLength={60} placeholder="For example, Living" autoComplete="off" />
        </div>
        <div className="grid gap-5 sm:grid-cols-4">
          <TextField<RoomInput> name="length" label="Length (m)" tip="room.dimensions" inputMode="decimal" autoComplete="off" />
          <TextField<RoomInput> name="width" label="Width (m)" inputMode="decimal" autoComplete="off" />
          <TextField<RoomInput> name="height" label="Ceiling Height (m)" inputMode="decimal" autoComplete="off" />
          <TextField<RoomInput> name="budget" label="Room Budget (AUD)" tip="room.budget" inputMode="decimal" autoComplete="off" />
        </div>
        <TextAreaField<RoomInput> name="notes" label="Notes" rows={2} />
        <FormError message={formError} />
        <div className="flex items-center gap-4">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : roomId ? "Save Room" : "Add Room"}
          </Button>
          <button type="button" className="text-sm underline underline-offset-4" onClick={onDone}>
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

  return (
    <div className="grid gap-4">
      {rooms.length === 0 && editing !== "new" ? <p className="text-muted-foreground">No rooms yet. Add each room or space you are designing so you can budget and present them one by one.</p> : null}
      {rooms.length > 0 ? (
        <ul className="-mt-px divide-y divide-border/70">
          {rooms.map((room) => (
            <li key={room.id} className="py-3.5">
              {editing === room.id ? (
                <RoomForm projectId={projectId} roomId={room.id} initial={room.values} onDone={() => setEditing(null)} />
              ) : (
                <div className="grid gap-x-5 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{room.name}</span>
                      {room.type ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{room.type}</span> : null}
                    </p>
                    <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{[room.dimensions, room.notes].filter(Boolean).join(". ") || "No dimensions yet"}</p>
                    {room.spend ? <BudgetBar use={room.spend} className="mt-2" barClassName="sm:max-w-sm" /> : null}
                  </div>
                  <div className="flex items-center gap-1 justify-self-start sm:justify-self-end">
                    <span className="mr-2 font-heading text-[1.35rem] leading-none tabular-nums">{room.budget}</span>
                    {confirming === room.id ? (
                      <>
                        <button type="button" className="inline-flex h-9 items-center rounded-full bg-destructive px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 pointer-coarse:h-11 dark:text-[#1c1a18]" onClick={() => remove(room.id)}>
                          Confirm Remove
                        </button>
                        <button type="button" className="inline-flex h-9 items-center rounded-full px-3 text-sm ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35 pointer-coarse:h-11" onClick={() => setConfirming(null)}>
                          Keep
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" title="Edit" className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:size-11" aria-label={`Edit ${room.name}`} onClick={() => setEditing(room.id)}>
                          <Pencil aria-hidden className="size-4" strokeWidth={1.7} />
                        </button>
                        <button type="button" title="Remove" className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive pointer-coarse:size-11" aria-label={`Remove ${room.name}`} onClick={() => setConfirming(room.id)}>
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
      ) : null}
      {editing === "new" ? (
        <RoomForm projectId={projectId} roomId={null} initial={empty} onDone={() => setEditing(null)} />
      ) : (
        <div>
          <Button type="button" variant="outline" onClick={() => setEditing("new")}>
            <Plus aria-hidden className="size-4" />
            Add a Room
          </Button>
        </div>
      )}
    </div>
  );
}
