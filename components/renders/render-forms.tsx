"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { changeOneItem, createRender, deleteRender, makeNewVersion } from "@/app/(app)/projects/render-actions";
import { fillRoomFromCatalogue } from "@/app/(app)/projects/selection-actions";
import { FormError } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const failure = "That did not work. Check your connection and try again.";
const selectClass = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm";

export type RenderRoom = {
  id: string;
  name: string;
  total: number;
  products: { item: string; product: string; supplier: string }[];
  missing: string[];
  unavailable: string[];
  photos: { id: string; label: string }[];
};

const joinNames = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

// What will be in the render, and what is stopping it. Renders only show products the studio can buy.
function RoomProducts({ projectId, room }: { projectId: string; room: RenderRoom }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const blocked = room.missing.length + room.unavailable.length;

  async function fill() {
    setBusy(true);
    setResult(null);
    const outcome = await fillRoomFromCatalogue(projectId, room.id).catch(() => null);
    setBusy(false);
    if (!outcome) return setResult(failure);
    if (!outcome.ok) return setResult(outcome.formError);
    setResult(
      outcome.notFound.length
        ? `Nothing suitable in the catalogue for ${joinNames(outcome.notFound)}. Add a product by hand on the Selections page, add a supplier that sells it, or remove the item.`
        : null,
    );
    if (outcome.filled.length) toast.success(`${outcome.filled.length} ${outcome.filled.length === 1 ? "product" : "products"} chosen from your catalogue`);
    router.refresh();
  }

  if (!room.total) {
    return (
      <div className="border border-border bg-card p-5 text-sm">
        <p className="font-medium">This room has no items yet.</p>
        <p className="mt-1 text-muted-foreground">
          A render only shows products from your suppliers.{" "}
          <Link href={`/projects/${projectId}/schedule`} className="text-foreground underline underline-offset-4">
            Add the items this room needs
          </Link>{" "}
          first.
        </p>
      </div>
    );
  }

  return (
    <div className="border border-border bg-card p-5 text-sm" aria-label="Products in this render">
      <p className="font-medium">
        {room.products.length} of {room.total} items have a product from your suppliers.
      </p>
      {room.products.length ? (
        <ul className="mt-3 grid gap-1">
          {room.products.map((p) => (
            <li key={p.item}>
              <span className="text-muted-foreground">{p.item}:</span> {p.product}, {p.supplier}
            </li>
          ))}
        </ul>
      ) : null}
      {blocked ? (
        <div className="mt-4 grid gap-3">
          <p role="status">
            {room.missing.length ? `Needs a product: ${joinNames(room.missing)}.` : null} {room.unavailable.length ? `No longer available to buy: ${joinNames(room.unavailable)}.` : null}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="button" variant="outline" disabled={busy} onClick={fill}>
              {busy ? "Choosing Products" : "Fill From Catalogue"}
            </Button>
            <Link href={`/projects/${projectId}/schedule`} className="underline underline-offset-4">
              Choose on the Selections Page
            </Link>
          </div>
          {busy ? <p className="text-muted-foreground">Searching your catalogue for each item. This can take up to a minute.</p> : null}
          {result ? <p className="font-medium text-destructive">{result}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

// Refreshes the page every few seconds while a render is being made.
export function RenderWatcher() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

function NotesField({ id, value, onChange, error }: { id: string; value: string; onChange: (v: string) => void; error: string | null }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex min-h-6 items-center gap-1.5">
        <Label htmlFor={id}>Notes for This Render</Label>
        <HelpTip tip="render.notes" />
      </div>
      <Textarea id={id} rows={3} maxLength={1000} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={`${id}-msg`} className="min-h-20 bg-card" />
      <div className="min-h-5">
        <p id={`${id}-msg`} role={error ? "alert" : undefined} className={error ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
          {error ?? "Optional. For example, evening light, or show the fireplace lit"}
        </p>
      </div>
    </div>
  );
}

export function NewRender({ projectId, rooms, defaultRoomId }: { projectId: string; rooms: RenderRoom[]; defaultRoomId: string }) {
  const router = useRouter();
  const roomField = useId();
  const baseField = useId();
  const notesField = useId();
  const [roomId, setRoomId] = useState(defaultRoomId);
  const [base, setBase] = useState("");
  const [notes, setNotes] = useState("");
  const [roomError, setRoomError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const room = rooms.find((r) => r.id === roomId);
  const ready = Boolean(room && room.total > 0 && !room.missing.length && !room.unavailable.length);
  const notesError = notes.length > 1000 ? "Keep the notes under 1,000 characters" : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!room) return setRoomError("Choose a room");
    if (notesError) return;
    setBusy(true);
    const result = await createRender(projectId, { roomId, notes, base: base ? { kind: "photo", itemId: base } : { kind: "none" } }).catch(() => null);
    setBusy(false);
    if (!result) return setFormError(failure);
    if (!result.ok) return setFormError("formError" in result ? result.formError : "Check the fields above and try again.");
    toast.success("Render started");
    setNotes("");
    router.push(`/projects/${projectId}/renders/${result.renderId}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Make a render" className="grid max-w-2xl gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <div className="flex min-h-6 items-center">
            <Label htmlFor={roomField}>Room</Label>
          </div>
          <select
            id={roomField}
            value={roomId}
            aria-invalid={roomError ? true : undefined}
            className={cn(selectClass, "aria-invalid:border-destructive")}
            onChange={(e) => {
              setRoomId(e.target.value);
              setBase("");
              setRoomError(null);
            }}
          >
            <option value="" disabled>
              Choose a room
            </option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <div className="min-h-5">
            {roomError ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {roomError}
              </p>
            ) : null}
          </div>
        </div>
        <div className="grid gap-1.5">
          <div className="flex min-h-6 items-center gap-1.5">
            <Label htmlFor={baseField}>Start From</Label>
            <HelpTip tip="render.base" />
          </div>
          <select id={baseField} value={base} onChange={(e) => setBase(e.target.value)} className={selectClass}>
            <option value="">A Description Only</option>
            {(room?.photos ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                Room Photo: {p.label}
              </option>
            ))}
          </select>
          <div className="min-h-5">
            <p className="text-sm text-muted-foreground">To start from the floor plan, open its 3D view and choose Use This View for a Render.</p>
          </div>
        </div>
      </div>
      {room ? <RoomProducts projectId={projectId} room={room} /> : null}
      <NotesField id={notesField} value={notes} onChange={setNotes} error={notesError} />
      <FormError message={formError} />
      <div className="flex items-center gap-4">
        <Button type="submit" size="lg" disabled={busy || (room ? !ready : false)}>
          {busy ? "Starting" : "Make Render"}
        </Button>
        <p className="text-sm text-muted-foreground">Takes about a minute.</p>
      </div>
    </form>
  );
}

export function NewVersion({ projectId, renderId }: { projectId: string; renderId: string }) {
  const router = useRouter();
  const notesField = useId();
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const notesError = notes.length > 1000 ? "Keep the notes under 1,000 characters" : null;

  return (
    <form
      noValidate
      aria-label="Make another version"
      className="grid max-w-2xl gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (notesError) return;
        setFormError(null);
        setBusy(true);
        const result = await makeNewVersion(projectId, renderId, notes).catch(() => null);
        setBusy(false);
        if (!result) return setFormError(failure);
        if (!result.ok) return setFormError("formError" in result ? result.formError : "Check the notes and try again.");
        toast.success("New version started");
        router.push(`/projects/${projectId}/renders/${result.renderId}`);
        router.refresh();
      }}
    >
      <NotesField id={notesField} value={notes} onChange={setNotes} error={notesError} />
      <FormError message={formError} />
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? "Starting" : "Make Another Version"}
        </Button>
      </div>
    </form>
  );
}

export function DeleteRender({ projectId, renderId }: { projectId: string; renderId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" className="text-sm underline underline-offset-4" onClick={() => setConfirming(true)}>
        Delete This Render
      </button>
    );
  }
  return (
    <span className="flex items-center gap-5 text-sm">
      <button
        type="button"
        className="font-medium text-destructive underline underline-offset-4"
        onClick={async () => {
          const result = await deleteRender(projectId, renderId).catch(() => null);
          if (!result?.ok) return void toast.error("The render could not be deleted. Try again.");
          toast.success("Render deleted");
          router.push(`/projects/${projectId}/renders`);
          router.refresh();
        }}
      >
        Confirm Delete
      </button>
      <button type="button" className="underline underline-offset-4" onClick={() => setConfirming(false)}>
        Keep
      </button>
    </span>
  );
}

export function ChangeOneItem({ projectId, renderId, items }: { projectId: string; renderId: string; items: { slotId: string; label: string }[] }) {
  const router = useRouter();
  const itemField = useId();
  const notesField = useId();
  const [slotId, setSlotId] = useState("");
  const [notes, setNotes] = useState("");
  const [itemError, setItemError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const notesError = notes.length > 1000 ? "Keep the notes under 1,000 characters" : null;

  return (
    <form
      noValidate
      aria-label="Change one item"
      className="grid max-w-2xl gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setFormError(null);
        if (!slotId) return setItemError("Choose the item to change");
        if (notesError) return;
        setBusy(true);
        const result = await changeOneItem(projectId, renderId, { slotId, notes }).catch(() => null);
        setBusy(false);
        if (!result) return setFormError(failure);
        if (!result.ok) return "fieldErrors" in result ? setItemError(result.fieldErrors.slotId?.[0] ?? "Check the fields and try again") : setFormError(result.formError);
        toast.success("Change started");
        router.push(`/projects/${projectId}/renders/${result.renderId}`);
        router.refresh();
      }}
    >
      <div className="grid gap-1.5">
        <div className="flex min-h-6 items-center gap-1.5">
          <Label htmlFor={itemField}>Item to Change</Label>
          <HelpTip tip="render.change" />
        </div>
        <select
          id={itemField}
          value={slotId}
          aria-invalid={itemError ? true : undefined}
          className={cn(selectClass, "max-w-md aria-invalid:border-destructive")}
          onChange={(e) => {
            setSlotId(e.target.value);
            setItemError(null);
          }}
        >
          <option value="" disabled>
            Choose an item
          </option>
          {items.map((i) => (
            <option key={i.slotId} value={i.slotId}>
              {i.label}
            </option>
          ))}
        </select>
        <div className="min-h-5">
          {itemError ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {itemError}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">It is changed to the product now selected for that item.</p>
          )}
        </div>
      </div>
      <NotesField id={notesField} value={notes} onChange={setNotes} error={notesError} />
      <FormError message={formError} />
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? "Starting" : "Change This Item"}
        </Button>
      </div>
    </form>
  );
}
