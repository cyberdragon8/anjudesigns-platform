"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { savePlan } from "@/app/(app)/projects/plan-actions";
import { FormError } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newId, placeFurniture, planBounds, rescalePlan, roomAreaM2, snap, tidyPlan, wallLength, type FurnitureItem, type Opening, type PlanGeometry, type PlanRoom, type Wall } from "@/lib/plans/geometry";
import type { TipKey } from "@/lib/help/tips";
import { cn } from "@/lib/utils";

type Selection = { kind: "wall" | "room" | "opening" | "furniture"; id: string } | null;
type Drag =
  | { kind: "wall-end"; id: string; end: 1 | 2 }
  | { kind: "room-move"; id: string; dx: number; dy: number }
  | { kind: "room-size"; id: string }
  | { kind: "furniture"; key: string; dx: number; dy: number }
  | null;

// A wall or opening drawn as a four cornered shape of real thickness, so it has a proper area to click and focus.
function band(x1: number, y1: number, x2: number, y2: number, width: number) {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = (-(y2 - y1) / length) * (width / 2);
  const ny = ((x2 - x1) / length) * (width / 2);
  return `${x1 + nx},${y1 + ny} ${x2 + nx},${y2 + ny} ${x2 - nx},${y2 - ny} ${x1 - nx},${y1 - ny}`;
}

// Moves or resizes a room, taking its outline along when it has one.
function reshapeRoom(room: PlanRoom, patch: Partial<PlanRoom>): PlanRoom {
  const next = { ...room, ...patch };
  if (!room.outline) return next;
  const sx = next.width / room.width;
  const sy = next.depth / room.depth;
  return { ...next, outline: room.outline.map(([x, y]) => [Math.round(next.x + (x - room.x) * sx), Math.round(next.y + (y - room.y) * sy)] as [number, number]) };
}

const metres = (mm: number) => `${Number((mm / 1000).toFixed(2))} m`;
const link = "text-sm underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline";

// A whole number field in millimetres that only commits values inside its range and says why otherwise.
function MmField({ label, value, min, max, tip, onCommit }: { label: string; value: number; min: number; max: number; tip?: TipKey; onCommit: (value: number) => void }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    // The value changed from outside this field, for example by dragging on the plan.
    setShown(value);
    setText(String(value));
  }
  const parsed = /^-?\d+$/.test(text.trim()) ? Number(text) : null;
  const error = parsed === null ? "Enter a whole number of millimetres" : parsed < min || parsed > max ? `Enter between ${min.toLocaleString("en-AU")} and ${max.toLocaleString("en-AU")}` : null;
  return (
    <div className="grid gap-1">
      <div className="flex min-h-6 items-center gap-1.5">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {tip ? <HelpTip tip={tip} /> : null}
      </div>
      <Input
        id={id}
        inputMode="numeric"
        value={text}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="bg-card"
        onChange={(e) => {
          setText(e.target.value);
          const next = /^-?\d+$/.test(e.target.value.trim()) ? Number(e.target.value) : null;
          if (next !== null && next >= min && next <= max) {
            setShown(next);
            onCommit(next);
          }
        }}
      />
      <div className="min-h-5">
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function PlanEditor({
  projectId,
  planId,
  initialName,
  initialGeometry,
  projectRooms,
  scaleConfirmed,
  sourceImageUrl,
  furnitureItems,
}: {
  projectId: string;
  planId: string;
  initialName: string;
  initialGeometry: PlanGeometry;
  projectRooms: { id: string; name: string }[];
  scaleConfirmed: boolean;
  // The uploaded plan, when it is an image, so it can be shown underneath for tracing.
  sourceImageUrl: string | null;
  furnitureItems: FurnitureItem[];
}) {
  const router = useRouter();
  const svg = useRef<SVGSVGElement>(null);
  const nameId = useId();
  const [plan, setPlan] = useState(initialGeometry);
  const [name, setName] = useState(initialName);
  const [selection, setSelection] = useState<Selection>(null);
  const [drawing, setDrawing] = useState<{ x: number; y: number } | null | "armed">(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [scaleSet, setScaleSet] = useState(scaleConfirmed);
  const [trueLength, setTrueLength] = useState("");
  const [underlayOn, setUnderlayOn] = useState(Boolean(sourceImageUrl && initialGeometry.underlay));
  // Height over width of the uploaded image, known once the browser has loaded it.
  const [underlayRatio, setUnderlayRatio] = useState<number | null>(null);
  const spots = useMemo(() => placeFurniture(plan, furnitureItems), [plan, furnitureItems]);
  // The view is fixed while dragging so the plan does not jump around under the pointer.
  const [frozenView, setFrozenView] = useState<ReturnType<typeof planBounds> | null>(null);

  const bounds = frozenView ?? planBounds(plan);
  const pad = Math.max(600, (bounds.maxX - bounds.minX) * 0.06);
  const view = { x: bounds.minX - pad, y: bounds.minY - pad, w: bounds.maxX - bounds.minX + pad * 2, h: bounds.maxY - bounds.minY + pad * 2 };
  // How many plan millimetres one screen pixel covers. Labels, handles and line weights are sized with it,
  // so they stay readable and easy to grab whether the drawing is 350 pixels wide on a phone or 1,000 on a desk.
  const [pixels, setPixels] = useState(1000);
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const measure = () => setPixels(Math.max(280, el.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Narrow screens get slightly larger marks, since they are worked with a finger.
  const unit = (view.w / pixels) * (pixels < 600 ? 1.15 : 1);

  const change = (next: PlanGeometry) => {
    setPlan(next);
    setDirty(true);
  };
  const updateWall = (id: string, patch: Partial<Wall>) => change({ ...plan, walls: plan.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)) });
  const updateRoom = (id: string, patch: Partial<PlanRoom>) => change({ ...plan, rooms: plan.rooms.map((r) => (r.id === id ? reshapeRoom(r, patch) : r)) });
  const placeSpot = (key: string, patch: { x?: number; y?: number; turned?: boolean }) => {
    const spot = spots.find((s) => s.key === key);
    if (!spot) return;
    const placed = { key, x: patch.x ?? spot.x, y: patch.y ?? spot.y, turned: patch.turned ?? spot.turned };
    change({ ...plan, furniture: [...(plan.furniture ?? []).filter((f) => f.key !== key), placed] });
  };
  const updateOpening = (id: string, patch: Partial<Opening>) => change({ ...plan, openings: plan.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) });

  const point = (event: { clientX: number; clientY: number }) => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: snap(p.x), y: snap(p.y) };
  };

  // Pulls a point onto a nearby wall end, so walls join up cleanly.
  const magnet = (p: { x: number; y: number }, ignoreWall?: string) => {
    for (const w of plan.walls) {
      if (w.id === ignoreWall) continue;
      for (const end of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) if (Math.hypot(end.x - p.x, end.y - p.y) <= 200) return end;
    }
    return p;
  };
  // Keeps a wall square to the page when it is nearly horizontal or vertical.
  const square = (p: { x: number; y: number }, anchor: { x: number; y: number }) => ({ x: Math.abs(p.x - anchor.x) <= 150 ? anchor.x : p.x, y: Math.abs(p.y - anchor.y) <= 150 ? anchor.y : p.y });

  function onPointerMove(event: React.PointerEvent) {
    if (!drag) return;
    const p = point(event);
    if (drag.kind === "wall-end") {
      const wall = plan.walls.find((w) => w.id === drag.id);
      if (!wall) return;
      const anchor = drag.end === 1 ? { x: wall.x2, y: wall.y2 } : { x: wall.x1, y: wall.y1 };
      const target = magnet(square(p, anchor), wall.id);
      updateWall(wall.id, drag.end === 1 ? { x1: target.x, y1: target.y } : { x2: target.x, y2: target.y });
    } else if (drag.kind === "furniture") placeSpot(drag.key, { x: p.x - drag.dx, y: p.y - drag.dy });
    else if (drag.kind === "room-move") updateRoom(drag.id, { x: p.x - drag.dx, y: p.y - drag.dy });
    else {
      const room = plan.rooms.find((r) => r.id === drag.id);
      if (room) updateRoom(room.id, { width: Math.max(300, p.x - room.x), depth: Math.max(300, p.y - room.y) });
    }
  }

  const startDrag = (event: React.PointerEvent, next: NonNullable<Drag>) => {
    event.stopPropagation();
    (event.target as Element).setPointerCapture?.(event.pointerId);
    setFrozenView(planBounds(plan));
    setDrag(next);
  };
  const endDrag = () => {
    setDrag(null);
    setFrozenView(null);
  };

  function onCanvasClick(event: React.MouseEvent) {
    if (drawing === null) return setSelection(null);
    const p = magnet(point(event));
    if (drawing === "armed") return setDrawing(p);
    const end = magnet(square(p, drawing));
    if (Math.hypot(end.x - drawing.x, end.y - drawing.y) >= 100) {
      const wall: Wall = { id: newId("w"), x1: drawing.x, y1: drawing.y, x2: end.x, y2: end.y, thickness: 90, external: false };
      change({ ...plan, walls: [...plan.walls, wall] });
      setSelection({ kind: "wall", id: wall.id });
    }
    setDrawing(null);
  }

  const selectedWall = selection?.kind === "wall" ? plan.walls.find((w) => w.id === selection.id) : undefined;
  const selectedRoom = selection?.kind === "room" ? plan.rooms.find((r) => r.id === selection.id) : undefined;
  const selectedOpening = selection?.kind === "opening" ? plan.openings.find((o) => o.id === selection.id) : undefined;
  const selectedSpot = selection?.kind === "furniture" ? spots.find((s) => s.key === selection.id) : undefined;
  const openingWall = selectedOpening ? plan.walls.find((w) => w.id === selectedOpening.wallId) : undefined;

  const problems = useMemo(() => {
    const list: string[] = [];
    if (name.trim().length < 2) list.push("Give the plan a name.");
    if (!plan.walls.length) list.push("Draw at least one wall before saving.");
    if (plan.walls.length > 400 || plan.openings.length > 400 || plan.rooms.length > 80) list.push("This plan has too many parts to save. Remove some walls, openings or rooms.");
    if (plan.rooms.some((r) => !r.name.trim())) list.push("Every room needs a name.");
    return list;
  }, [name, plan]);

  async function save() {
    setFormError(null);
    if (problems.length) return setFormError(problems[0]);
    setSaving(true);
    const result = await savePlan(projectId, planId, { name: name.trim(), geometry: tidyPlan(plan), scaleConfirmed: scaleSet }).catch(() => null);
    setSaving(false);
    if (!result) return setFormError("That did not save. Check your connection and try again.");
    if (!result.ok) return setFormError(result.formError);
    setPlan(tidyPlan(plan));
    setDirty(false);
    toast.success("Plan saved");
    router.refresh();
  }

  function addOpening(wall: Wall, type: "door" | "window") {
    const length = wallLength(wall);
    const width = Math.min(type === "door" ? 820 : 1500, Math.max(200, length - 200));
    const opening: Opening = { id: newId("o"), wallId: wall.id, type, offset: Math.max(0, snap((length - width) / 2, 10)), width, head: type === "door" ? 2040 : 2100, sill: type === "door" ? 0 : 900 };
    change({ ...plan, openings: [...plan.openings, opening] });
    setSelection({ kind: "opening", id: opening.id });
  }

  function applyTrueLength(wall: Wall) {
    const real = Number(trueLength);
    const drawn = wallLength(wall);
    if (!/^\d+$/.test(trueLength.trim()) || real < 300 || real > 100_000 || !drawn) return setFormError("Enter the wall's real length in whole millimetres, between 300 and 100,000.");
    setFormError(null);
    change(rescalePlan(plan, real / drawn));
    setScaleSet(true);
    setTrueLength("");
    toast.success("Whole plan rescaled");
  }

  const keySelect = (next: NonNullable<Selection>) => (event: React.KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelection(next);
    }
  };

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-8">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex flex-wrap gap-1.5 rounded-full bg-card p-1.5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <Button type="button" variant={drawing !== null ? "default" : "outline"} onClick={() => setDrawing(drawing === null ? "armed" : null)}>
            {drawing !== null ? "Cancel Drawing" : "Draw a Wall"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const room: PlanRoom = { id: newId("r"), name: "New Room", roomId: null, x: snap(bounds.minX), y: snap(bounds.maxY + 600), width: 4000, depth: 3500 };
              change({ ...plan, rooms: [...plan.rooms, room] });
              setSelection({ kind: "room", id: room.id });
            }}
          >
            Add a Room Label
          </Button>
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {drawing === "armed" ? "Click where the wall starts." : drawing ? "Click where the wall ends." : "Click a wall, room, door or window to edit it. Drag the round handles to reshape."}
          </p>
        </div>
        <svg
          ref={svg}
          role="group"
          aria-label="Floor plan drawing"
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          className={cn("aspect-[4/3] w-full touch-none rounded-2xl border border-border bg-card", drawing !== null && "cursor-crosshair")}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={onCanvasClick}
        >
          {underlayOn && sourceImageUrl && plan.underlay && underlayRatio ? (
            <image href={sourceImageUrl} x={plan.underlay.x} y={plan.underlay.y} width={plan.underlay.width} height={plan.underlay.width * underlayRatio} opacity={0.45} preserveAspectRatio="none" pointerEvents="none" aria-hidden />
          ) : null}
          {plan.rooms.map((room) => {
            const on = selection?.kind === "room" && selection.id === room.id;
            // A room with its own outline is drawn in that shape. Otherwise it is its rectangle.
            const shape = room.outline ?? [[room.x, room.y], [room.x + room.width, room.y], [room.x + room.width, room.y + room.depth], [room.x, room.y + room.depth]];
            return (
              <g key={room.id}>
                <polygon
                  points={shape.map(([x, y]) => `${x},${y}`).join(" ")}
                  role="button"
                  tabIndex={0}
                  aria-label={`Room ${room.name}, ${metres(room.width)} by ${metres(room.depth)}`}
                  aria-pressed={on}
                  fill={on ? "#e6dfd3" : "#f1ebe2"}
                  fillOpacity={underlayOn ? 0.35 : 1}
                  stroke={on ? "#1a1714" : "none"}
                  strokeWidth={unit * 1.5}
                  strokeDasharray={`${unit * 6} ${unit * 4}`}
                  className="cursor-move outline-none focus-visible:stroke-[#1a1714]"
                  onClick={(e) => {
                    if (drawing !== null) return;
                    e.stopPropagation();
                    setSelection({ kind: "room", id: room.id });
                  }}
                  onKeyDown={keySelect({ kind: "room", id: room.id })}
                  onPointerDown={(e) => {
                    if (drawing !== null) return;
                    const p = point(e);
                    setSelection({ kind: "room", id: room.id });
                    startDrag(e, { kind: "room-move", id: room.id, dx: p.x - room.x, dy: p.y - room.y });
                  }}
                />
                <text x={room.x + room.width / 2} y={room.y + room.depth / 2} textAnchor="middle" fontSize={unit * 17} fontWeight={600} fill="#1a1714" pointerEvents="none">
                  {room.name}
                </text>
                <text x={room.x + room.width / 2} y={room.y + room.depth / 2 + unit * 20} textAnchor="middle" fontSize={unit * 13} fill="#5f574e" pointerEvents="none">
                  {metres(room.width)} by {metres(room.depth)}, {roomAreaM2(room)} m²
                </text>
                {on ? <circle cx={room.x + room.width} cy={room.y + room.depth} r={unit * 9} fill="#1a1714" className="cursor-nwse-resize" aria-hidden onPointerDown={(e) => startDrag(e, { kind: "room-size", id: room.id })} /> : null}
              </g>
            );
          })}

          {plan.walls.map((wall) => {
            const on = selection?.kind === "wall" && selection.id === wall.id;
            return (
              <polygon
                key={wall.id}
                points={band(wall.x1, wall.y1, wall.x2, wall.y2, Math.max(wall.thickness, unit * 5))}
                role="button"
                tabIndex={0}
                aria-label={`${wall.external ? "Outside" : "Inside"} wall, ${metres(wallLength(wall))} long`}
                aria-pressed={on}
                fill={on ? "#c4453f" : "#1a1714"}
                className="cursor-pointer outline-none focus-visible:fill-[#c4453f]"
                onClick={(e) => {
                  if (drawing !== null) return;
                  e.stopPropagation();
                  setSelection({ kind: "wall", id: wall.id });
                }}
                onKeyDown={keySelect({ kind: "wall", id: wall.id })}
              />
            );
          })}

          {plan.openings.map((o) => {
            const wall = plan.walls.find((w) => w.id === o.wallId);
            if (!wall) return null;
            const length = wallLength(wall) || 1;
            const ux = (wall.x2 - wall.x1) / length;
            const uy = (wall.y2 - wall.y1) / length;
            const on = selection?.kind === "opening" && selection.id === o.id;
            return (
              <polygon
                key={o.id}
                points={band(wall.x1 + ux * o.offset, wall.y1 + uy * o.offset, wall.x1 + ux * (o.offset + o.width), wall.y1 + uy * (o.offset + o.width), Math.max(wall.thickness, unit * 5) * (o.type === "door" ? 1.2 : 0.6))}
                role="button"
                tabIndex={0}
                aria-label={`${o.type === "door" ? "Door" : "Window"}, ${metres(o.width)} wide`}
                aria-pressed={on}
                fill={on ? "#c4453f" : o.type === "door" ? "#fffdf9" : "#9fb8c4"}
                stroke={o.type === "door" ? "#1a1714" : "none"}
                strokeWidth={unit}
                className="cursor-pointer outline-none focus-visible:fill-[#c4453f]"
                onClick={(e) => {
                  if (drawing !== null) return;
                  e.stopPropagation();
                  setSelection({ kind: "opening", id: o.id });
                }}
                onKeyDown={keySelect({ kind: "opening", id: o.id })}
              />
            );
          })}

          {spots.map((spot) => {
            const on = selection?.kind === "furniture" && selection.id === spot.key;
            const w = spot.turned ? spot.depthMm : spot.widthMm;
            const d = spot.turned ? spot.widthMm : spot.depthMm;
            return (
              <g key={spot.key}>
                <rect
                  x={spot.x - w / 2}
                  y={spot.y - d / 2}
                  width={w}
                  height={d}
                  role="button"
                  tabIndex={0}
                  aria-label={`Furniture ${spot.name}, ${metres(spot.widthMm)} by ${metres(spot.depthMm)}`}
                  aria-pressed={on}
                  fill={on ? "#c4453f" : "#9a8c78"}
                  fillOpacity={0.85}
                  stroke="#1a1714"
                  strokeWidth={unit}
                  className="cursor-move outline-none focus-visible:fill-[#c4453f]"
                  onClick={(e) => {
                    if (drawing !== null) return;
                    e.stopPropagation();
                    setSelection({ kind: "furniture", id: spot.key });
                  }}
                  onKeyDown={keySelect({ kind: "furniture", id: spot.key })}
                  onPointerDown={(e) => {
                    if (drawing !== null) return;
                    const p = point(e);
                    setSelection({ kind: "furniture", id: spot.key });
                    startDrag(e, { kind: "furniture", key: spot.key, dx: p.x - spot.x, dy: p.y - spot.y });
                  }}
                />
                <text x={spot.x} y={spot.y + unit * 4} textAnchor="middle" fontSize={unit * 11} fill="#fffdf9" pointerEvents="none">
                  {spot.name}
                </text>
              </g>
            );
          })}

          {selectedWall
            ? ([1, 2] as const).map((end) => (
                <circle
                  key={end}
                  cx={end === 1 ? selectedWall.x1 : selectedWall.x2}
                  cy={end === 1 ? selectedWall.y1 : selectedWall.y2}
                  r={unit * 9}
                  fill="#fffdf9"
                  stroke="#c4453f"
                  strokeWidth={unit * 3}
                  className="cursor-grab"
                  aria-hidden
                  onPointerDown={(e) => startDrag(e, { kind: "wall-end", id: selectedWall.id, end })}
                  onClick={(e) => e.stopPropagation()}
                />
              ))
            : null}
          {drawing && drawing !== "armed" ? <circle cx={drawing.x} cy={drawing.y} r={unit * 7} fill="#c4453f" aria-hidden /> : null}
        </svg>
        <p className="mt-3 text-sm text-muted-foreground">
          {plan.walls.length === 1 ? "1 wall" : `${plan.walls.length} walls`}, {plan.openings.length === 1 ? "1 door or window" : `${plan.openings.length} doors and windows`}, {plan.rooms.length === 1 ? "1 room" : `${plan.rooms.length} rooms`}
          {spots.length ? `, ${spots.length === 1 ? "1 piece of furniture" : `${spots.length} pieces of furniture`}` : ""}. Positions snap to 50 mm.
        </p>
        {sourceImageUrl && plan.underlay ? (
          <label className="mt-3 inline-flex items-center gap-2 rounded-full bg-card py-2 pl-3.5 pr-4 text-sm shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
            <input type="checkbox" className="size-4 accent-[var(--foreground)]" checked={underlayOn} onChange={(e) => setUnderlayOn(e.target.checked)} />
            Show the Original Plan Underneath
            <HelpTip tip="plan.underlay" />
            {/* Loaded once, out of sight, only to learn the image's proportions. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
            <img src={sourceImageUrl} alt="" className="hidden" onLoad={(e) => setUnderlayRatio(e.currentTarget.naturalHeight / Math.max(1, e.currentTarget.naturalWidth))} />
          </label>
        ) : null}
      </div>

      <aside aria-label="Plan details" className="grid content-start gap-6 rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-7">
        {!selection ? (
          <section className="grid gap-2">
            <h2 className="text-2xl leading-tight">Plan</h2>
            <div className="grid gap-1">
              <label htmlFor={nameId} className="text-sm font-medium">
                Plan Name
              </label>
              <Input
                id={nameId}
                value={name}
                maxLength={80}
                className="bg-card"
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="mt-2">
              <MmField label="Ceiling Height (mm)" tip="plan.ceiling" value={plan.ceilingHeight} min={1800} max={8000} onCommit={(v) => change({ ...plan, ceilingHeight: v })} />
            </div>
          </section>
        ) : null}

        {selectedWall ? (
          <section aria-label="Selected wall" className="grid gap-2">
            <h2 className="text-2xl leading-tight">Wall, {metres(wallLength(selectedWall))}</h2>
            <MmField label="Thickness (mm)" value={selectedWall.thickness} min={40} max={600} onCommit={(v) => updateWall(selectedWall.id, { thickness: v })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--foreground)]" checked={selectedWall.external} onChange={(e) => updateWall(selectedWall.id, { external: e.target.checked, thickness: e.target.checked ? Math.max(selectedWall.thickness, 230) : selectedWall.thickness })} />
              Outside Wall
              <HelpTip tip="plan.external" />
            </label>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              <button type="button" className={link} onClick={() => addOpening(selectedWall, "door")}>
                Add a Door
              </button>
              <button type="button" className={link} onClick={() => addOpening(selectedWall, "window")}>
                Add a Window
              </button>
              <button
                type="button"
                className={cn(link, "text-destructive")}
                onClick={() => {
                  change({ ...plan, walls: plan.walls.filter((w) => w.id !== selectedWall.id), openings: plan.openings.filter((o) => o.wallId !== selectedWall.id) });
                  setSelection(null);
                }}
              >
                Delete Wall
              </button>
            </div>
            <div className="mt-5 border-t border-border pt-4">
              <div className="flex min-h-6 items-center gap-1.5">
                <label htmlFor={`${nameId}-scale`} className="text-sm font-medium">
                  This Wall Is Really (mm)
                </label>
                <HelpTip tip="plan.scale" />
              </div>
              <div className="mt-1 flex gap-2">
                <Input id={`${nameId}-scale`} inputMode="numeric" value={trueLength} onChange={(e) => setTrueLength(e.target.value)} placeholder={String(wallLength(selectedWall))} className="bg-card" />
                <Button type="button" variant="outline" onClick={() => applyTrueLength(selectedWall)}>
                  Rescale Plan
                </Button>
              </div>
            </div>
          </section>
        ) : null}

        {selectedOpening && openingWall ? (
          <section aria-label="Selected door or window" className="grid gap-2">
            <h2 className="text-2xl leading-tight">{selectedOpening.type === "door" ? "Door" : "Window"}</h2>
            <MmField label="Width (mm)" value={selectedOpening.width} min={200} max={Math.min(10_000, Math.max(200, wallLength(openingWall)))} onCommit={(v) => updateOpening(selectedOpening.id, { width: v })} />
            <MmField label="Distance From Wall Start (mm)" tip="plan.offset" value={selectedOpening.offset} min={0} max={Math.max(0, wallLength(openingWall) - selectedOpening.width)} onCommit={(v) => updateOpening(selectedOpening.id, { offset: v })} />
            <MmField label="Top of Opening Above Floor (mm)" value={selectedOpening.head} min={300} max={6000} onCommit={(v) => updateOpening(selectedOpening.id, { head: v })} />
            {selectedOpening.type === "window" ? <MmField label="Sill Height (mm)" value={selectedOpening.sill} min={0} max={Math.max(0, selectedOpening.head - 100)} onCommit={(v) => updateOpening(selectedOpening.id, { sill: v })} /> : null}
            <div>
              <button
                type="button"
                className={cn(link, "text-destructive")}
                onClick={() => {
                  change({ ...plan, openings: plan.openings.filter((o) => o.id !== selectedOpening.id) });
                  setSelection(null);
                }}
              >
                Delete {selectedOpening.type === "door" ? "Door" : "Window"}
              </button>
            </div>
          </section>
        ) : null}

        {selectedRoom ? (
          <section aria-label="Selected room" className="grid gap-2">
            <h2 className="text-2xl leading-tight">Room</h2>
            <div className="grid gap-1">
              <label htmlFor={`${nameId}-room`} className="text-sm font-medium">
                Room Name
              </label>
              <Input id={`${nameId}-room`} value={selectedRoom.name} maxLength={80} aria-invalid={!selectedRoom.name.trim() ? true : undefined} className="bg-card" onChange={(e) => updateRoom(selectedRoom.id, { name: e.target.value })} />
              <div className="min-h-5">
                {!selectedRoom.name.trim() ? (
                  <p role="alert" className="text-sm font-medium text-destructive">
                    Enter a room name
                  </p>
                ) : null}
              </div>
            </div>
            <div className="grid gap-1">
              <div className="flex min-h-6 items-center gap-1.5">
                <label htmlFor={`${nameId}-link`} className="text-sm font-medium">
                  Project Room
                </label>
                <HelpTip tip="plan.roomLink" />
              </div>
              <select id={`${nameId}-link`} value={selectedRoom.roomId ?? ""} className="h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm" onChange={(e) => updateRoom(selectedRoom.id, { roomId: e.target.value || null })}>
                <option value="">Not Linked</option>
                {projectRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <div className="min-h-5" />
            </div>
            <MmField label="Width (mm)" value={selectedRoom.width} min={300} max={100_000} onCommit={(v) => updateRoom(selectedRoom.id, { width: v })} />
            <MmField label="Depth (mm)" value={selectedRoom.depth} min={300} max={100_000} onCommit={(v) => updateRoom(selectedRoom.id, { depth: v })} />
            <div>
              <button
                type="button"
                className={cn(link, "text-destructive")}
                onClick={() => {
                  change({ ...plan, rooms: plan.rooms.filter((r) => r.id !== selectedRoom.id) });
                  setSelection(null);
                }}
              >
                Delete Room Label
              </button>
            </div>
          </section>
        ) : null}

        {selectedSpot ? (
          <section aria-label="Selected furniture" className="grid gap-3">
            <h2 className="text-2xl leading-tight">{selectedSpot.name}</h2>
            <p className="text-sm text-muted-foreground">
              {metres(selectedSpot.widthMm)} wide, {metres(selectedSpot.depthMm)} deep, {metres(selectedSpot.heightMm)} high. Drag it on the plan to place it.
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <button type="button" className={link} onClick={() => placeSpot(selectedSpot.key, { turned: !selectedSpot.turned })}>
                Turn a Quarter
              </button>
              <button type="button" className={link} disabled={!(plan.furniture ?? []).some((f) => f.key === selectedSpot.key)} onClick={() => change({ ...plan, furniture: (plan.furniture ?? []).filter((f) => f.key !== selectedSpot.key) })}>
                Put Back Automatically
              </button>
            </div>
          </section>
        ) : null}

        {selection ? (
          <div>
            <button type="button" className={link} onClick={() => setSelection(null)}>
              Back to Plan Settings
            </button>
          </div>
        ) : null}

        <div className="grid gap-3 border-t border-border/70 pt-5">
          {!scaleSet ? <p className="rounded-xl bg-brand/10 p-3.5 text-sm leading-relaxed">The size of this plan is a guess. Select a wall you know the real length of and use Rescale Plan.</p> : null}
          <FormError message={formError} />
          <Button type="button" size="lg" onClick={save} disabled={saving || !dirty}>
            {saving ? "Saving" : "Save Plan"}
          </Button>
          {dirty ? <p className="text-sm text-muted-foreground">You have unsaved changes.</p> : null}
        </div>
      </aside>
    </div>
  );
}
