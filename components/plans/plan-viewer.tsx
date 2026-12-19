"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PerspectiveCamera } from "three";
import type { FurnitureItem, PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";
import { buildSceneModel, type SceneFinish, type SceneFurniture } from "@/lib/plans/scene";
import { cn } from "@/lib/utils";
import { CaptureHandle } from "./capture-context";
import { PlanScene, sceneCanvasProps, timesOfDay, type TimeOfDay } from "./plan-scene";

export type FurnitureBlock = FurnitureItem;

// Moves and aims the camera when the view changes, rather than rebuilding the whole scene.
function CameraRig({ position, fov, lookAt }: { position: [number, number, number]; fov: number; lookAt: [number, number, number] | null }) {
  const getState = useThree((state) => state.get);
  const [x, y, z] = position;
  const [lx, ly, lz] = lookAt ?? [0, 0, 0];
  const aim = lookAt !== null;
  useEffect(() => {
    // Three.js cameras are changed in place. The current one is read from the scene at the time of the change.
    const camera = getState().camera as PerspectiveCamera;
    camera.position.set(x, y, z);
    camera.fov = fov;
    if (aim) camera.lookAt(lx, ly, lz);
    camera.updateProjectionMatrix();
  }, [getState, x, y, z, fov, aim, lx, ly, lz]);
  return null;
}

const STEP = 0.5; // metres per step when walking
const TURN = Math.PI / 12; // 15 degrees per turn

export default function PlanViewer({ plan, furniture, pieces = [], finishes = [] }: { plan: PlanGeometry; furniture: FurnitureBlock[]; pieces?: Piece[]; finishes?: SceneFinish[] }) {
  const selectId = useId();
  const [inside, setInside] = useState("");
  const [labels, setLabels] = useState(false);
  const [time, setTime] = useState<TimeOfDay>("midday");
  // Where the viewer is standing and which way they face, when walking through.
  const [walk, setWalk] = useState<{ x: number; z: number; yaw: number } | null>(null);
  const drag = useRef<number | null>(null);
  // Pieces the designer placed on the plan win. A plan with none placed falls back to setting out the selections in rows.
  const model = useMemo(() => buildSceneModel(plan, pieces, finishes, { furniture }), [plan, pieces, finishes, furniture]);
  const { bounds, span } = model;
  const centre = { x: model.centre[0], z: model.centre[1] };
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = pieces.find((p) => p.id === pickedId) ?? null;
  const room = model.rooms.find((r) => r.id === inside);

  const enter = (roomId: string) => {
    setInside(roomId);
    const target = model.rooms.find((r) => r.id === roomId);
    setWalk(target ? { x: target.centre[0], z: target.centre[1], yaw: 0 } : null);
  };
  // Walking stays within a metre of the plan so the viewer cannot wander off into empty space.
  const move = (forward: number, turn: number) =>
    setWalk((w) => {
      if (!w) return w;
      const yaw = w.yaw + turn;
      const x = Math.min(bounds.maxX + 1, Math.max(bounds.minX - 1, w.x + Math.sin(yaw) * forward));
      const z = Math.min(bounds.maxZ + 1, Math.max(bounds.minZ - 1, w.z - Math.cos(yaw) * forward));
      return { x, z, yaw };
    });

  useEffect(() => {
    if (!walk) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest("input, select, textarea")) return;
      const key = event.key.toLowerCase();
      const action = key === "arrowup" || key === "w" ? [STEP, 0] : key === "arrowdown" || key === "s" ? [-STEP, 0] : key === "arrowleft" || key === "a" ? [0, -TURN] : key === "arrowright" || key === "d" ? [0, TURN] : null;
      if (!action) return;
      event.preventDefault();
      move(action[0], action[1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // move only depends on the plan's bounds, which do not change while this view is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk !== null]);

  const cameraPosition: [number, number, number] = walk ? [walk.x, 1.6, walk.z] : [centre.x + span * 0.55, span * 1.15, centre.z + span * 1.0];
  const lookAt: [number, number, number] | null = walk ? [walk.x + Math.sin(walk.yaw), 1.55, walk.z - Math.cos(walk.yaw)] : null;
  const cameraFov = walk ? 70 : 45;
  const walkButton = "h-11 min-w-24 rounded-md px-5 text-sm font-medium transition-colors hover:bg-muted active:bg-muted";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3 rounded-2xl bg-card px-5 py-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
        <div className="grid gap-1">
          <label htmlFor={selectId} className="text-sm font-medium">
            View
          </label>
          <select id={selectId} value={inside} onChange={(e) => enter(e.target.value)} className="h-10 rounded-md border border-input bg-background px-4 text-sm">
            <option value="">Whole Plan From Above</option>
            {plan.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                Standing in {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <span className="text-sm font-medium" id={`${selectId}-time`}>
            Light
          </span>
          <div role="radiogroup" aria-labelledby={`${selectId}-time`} className="inline-flex h-10 rounded-md bg-muted p-1">
            {timesOfDay.map((t) => (
              <button key={t.value} type="button" role="radio" aria-checked={time === t.value} onClick={() => setTime(t.value)} className={cn("rounded px-3 text-sm transition-colors", time === t.value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--foreground)]" checked={labels} onChange={(e) => setLabels(e.target.checked)} />
          Show Labels
        </label>
        <p className="pb-2.5 text-sm text-muted-foreground">{walk ? "Drag to look around. Use the buttons or arrow keys to walk." : "Drag to turn, pinch or scroll to zoom, two fingers or right drag to move."}</p>
      </div>
      <div
        className="aspect-[4/3] w-full touch-none overflow-hidden rounded-2xl bg-[#f1ebe2] shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:aspect-[16/9]"
        role="img"
        aria-label={`3D view of the plan${room ? `, standing in ${room.name}` : " from above"}`}
        onPointerDown={(e) => {
          if (walk) drag.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (!walk || drag.current === null) return;
          const dx = e.clientX - drag.current;
          drag.current = e.clientX;
          move(0, -dx * 0.005);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      >
        <Canvas {...sceneCanvasProps} camera={{ position: cameraPosition, fov: cameraFov, near: 0.05, far: 1000 }}>
          <CameraRig position={cameraPosition} fov={cameraFov} lookAt={lookAt} />
          <CaptureHandle />
          <PlanScene model={model} timeOfDay={time} showCeiling={walk !== null} showLabels={labels} walking={walk !== null} pickedId={pickedId} onPick={(p: SceneFurniture) => setPickedId((current) => (current === p.id ? null : p.id))} />
          {walk ? null : <OrbitControls key="overview" target={[centre.x, 0.5, centre.z]} maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={span * 4} />}
        </Canvas>
      </div>
      {pieces.length ? (
        <p role="status" className="mt-3 min-h-6 text-sm">
          {picked ? (
            <>
              <span className="font-medium">{picked.name}</span>: {picked.productName}
              {picked.size.sized ? `, ${picked.size.widthMm / 1000} m by ${picked.size.depthMm / 1000} m, ${picked.size.heightMm / 1000} m high` : ", no size on file"}
            </>
          ) : (
            <span className="text-muted-foreground">Click a block to see which product it is.</span>
          )}
        </p>
      ) : null}
      {walk ? (
        <div role="group" aria-label="Walk controls" className="mt-4 inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-card p-1.5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <button type="button" className={walkButton} onClick={() => move(0, -TURN)}>
            Turn Left
          </button>
          <button type="button" className={walkButton} onClick={() => move(STEP, 0)}>
            Walk Forward
          </button>
          <button type="button" className={walkButton} onClick={() => move(-STEP, 0)}>
            Step Back
          </button>
          <button type="button" className={walkButton} onClick={() => move(0, TURN)}>
            Turn Right
          </button>
        </div>
      ) : null}
    </div>
  );
}
