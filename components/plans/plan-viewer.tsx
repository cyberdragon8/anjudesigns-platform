"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CanvasTexture, LinearFilter, Shape, SRGBColorSpace, TextureLoader, type PerspectiveCamera, type Texture } from "three";
import { placeFurniture, planBounds, wallLength, wallPieces, type FurnitureItem, type PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";

export type FurnitureBlock = FurnitureItem;

const m = (mm: number) => mm / 1000;

function Walls({ plan }: { plan: PlanGeometry }) {
  return (
    <>
      {plan.walls.flatMap((wall) => {
        const length = wallLength(wall);
        if (!length) return [];
        const ux = (wall.x2 - wall.x1) / length;
        const uy = (wall.y2 - wall.y1) / length;
        const angle = -Math.atan2(uy, ux);
        return wallPieces(wall, plan.openings, plan.ceilingHeight).map((piece, i) => {
          const mid = (piece.start + piece.end) / 2;
          return (
            <mesh key={`${wall.id}-${i}`} position={[m(wall.x1 + ux * mid), m((piece.bottom + piece.top) / 2), m(wall.y1 + uy * mid)]} rotation={[0, angle, 0]} castShadow receiveShadow>
              <boxGeometry args={[m(piece.end - piece.start), m(piece.top - piece.bottom), m(wall.thickness)]} />
              <meshStandardMaterial color={wall.external ? "#f3eee6" : "#fdfbf7"} />
            </mesh>
          );
        });
      })}
    </>
  );
}

// A room's floor. Rooms with their own outline, such as an L shape, are drawn in that shape.
function Floor({ room }: { room: PlanGeometry["rooms"][number] }) {
  const shape = useMemo(() => {
    if (!room.outline) return null;
    const made = new Shape();
    room.outline.forEach(([x, y], i) => (i === 0 ? made.moveTo(m(x), -m(y)) : made.lineTo(m(x), -m(y))));
    made.closePath();
    return made;
  }, [room.outline]);
  if (shape) {
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color="#d8c4a4" />
      </mesh>
    );
  }
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[m(room.x + room.width / 2), 0, m(room.y + room.depth / 2)]} receiveShadow>
      <planeGeometry args={[m(room.width), m(room.depth)]} />
      <meshStandardMaterial color="#d8c4a4" />
    </mesh>
  );
}

// A text label that always faces the camera. It is drawn onto a small image inside the 3D scene,
// so nothing is added to the page outside the canvas.
function Label({ text, position, dark, height }: { text: string; position: [number, number, number]; dark?: boolean; height: number }) {
  const { texture, aspect } = useMemo(() => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    const font = "600 44px system-ui, sans-serif";
    context.font = font;
    canvas.width = Math.ceil(context.measureText(text).width) + 48;
    canvas.height = 76;
    context.fillStyle = dark ? "#1a1714" : "#fffdf9";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = font;
    context.fillStyle = dark ? "#f7f3ed" : "#1a1714";
    context.textBaseline = "middle";
    context.fillText(text, 24, canvas.height / 2 + 2);
    const made = new CanvasTexture(canvas);
    made.minFilter = LinearFilter;
    return { texture: made, aspect: canvas.width / canvas.height };
  }, [text, dark]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={position} scale={[height * aspect, height, 1]} renderOrder={10}>
      <spriteMaterial map={texture} depthTest={false} transparent />
    </sprite>
  );
}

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

// The product's own picture, laid on the top of its block. Only pictures from our own site are used, so the view
// can still be captured for a render. A picture that fails to load simply leaves the top plain.
function useTopImage(url: string | null) {
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    if (!url || !url.startsWith("/")) return;
    let live = true;
    let loaded: Texture | null = null;
    new TextureLoader().load(
      url,
      (t) => {
        t.colorSpace = SRGBColorSpace;
        loaded = t;
        if (live) setTexture(t);
        else t.dispose();
      },
      undefined,
      () => undefined,
    );
    return () => {
      live = false;
      loaded?.dispose();
      setTexture(null);
    };
  }, [url]);
  return url ? texture : null;
}

// A placed product as a plain block at its true width, depth and height, in its own colour.
function PieceBlock({ piece, onPick, picked }: { piece: Piece; onPick: (piece: Piece) => void; picked: boolean }) {
  const top = useTopImage(piece.imageUrl);
  const height = Math.max(10, piece.size.heightMm);
  const colour = picked ? "#c4453f" : piece.colour;
  return (
    <group position={[m(piece.x), m(height) / 2, m(piece.y)]} rotation={[0, (-piece.rotation * Math.PI) / 180, 0]}>
      <mesh
        castShadow={!piece.flat}
        receiveShadow
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          onPick(piece);
        }}
      >
        <boxGeometry args={[m(piece.size.widthMm), m(height), m(piece.size.depthMm)]} />
        {/* Box faces in order: right, left, top, bottom, front, back. */}
        {[0, 1, 2, 3, 4, 5].map((face) => (
          <meshStandardMaterial key={face} attach={`material-${face}`} color={face === 2 && top && !picked ? "#ffffff" : colour} map={face === 2 && !picked ? top : null} transparent={!piece.size.sized} opacity={piece.size.sized ? 1 : 0.6} />
        ))}
      </mesh>
    </group>
  );
}

const STEP = 0.5; // metres per step when walking
const TURN = Math.PI / 12; // 15 degrees per turn

export default function PlanViewer({ plan, furniture, pieces = [] }: { plan: PlanGeometry; furniture: FurnitureBlock[]; pieces?: Piece[] }) {
  const selectId = useId();
  const [inside, setInside] = useState("");
  const [labels, setLabels] = useState(true);
  // Where the viewer is standing and which way they face, when walking through.
  const [walk, setWalk] = useState<{ x: number; z: number; yaw: number } | null>(null);
  const drag = useRef<number | null>(null);
  const bounds = planBounds(plan);
  const centre = { x: m((bounds.minX + bounds.maxX) / 2), z: m((bounds.minY + bounds.maxY) / 2) };
  const span = Math.max(m(bounds.maxX - bounds.minX), m(bounds.maxY - bounds.minY), 4);
  // Pieces the designer placed on the plan win. A plan with none placed falls back to setting out the selections in rows.
  const spots = useMemo(() => (pieces.length ? [] : placeFurniture(plan, furniture)), [plan, furniture, pieces.length]);
  const [picked, setPicked] = useState<Piece | null>(null);
  const room = plan.rooms.find((r) => r.id === inside);

  const enter = (roomId: string) => {
    setInside(roomId);
    const target = plan.rooms.find((r) => r.id === roomId);
    setWalk(target ? { x: m(target.x + target.width / 2), z: m(target.y + target.depth / 2), yaw: 0 } : null);
  };
  // Walking stays within a metre of the plan so the viewer cannot wander off into empty space.
  const move = (forward: number, turn: number) =>
    setWalk((w) => {
      if (!w) return w;
      const yaw = w.yaw + turn;
      const x = Math.min(m(bounds.maxX) + 1, Math.max(m(bounds.minX) - 1, w.x + Math.sin(yaw) * forward));
      const z = Math.min(m(bounds.maxY) + 1, Math.max(m(bounds.minY) - 1, w.z - Math.cos(yaw) * forward));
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
  // Labels grow with the plan so they stay readable from above.
  const labelHeight = Math.max(0.3, span * 0.045);
  const walkButton = "h-11 min-w-24 rounded-full px-5 text-sm font-medium transition-colors hover:bg-muted active:bg-muted";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3 rounded-2xl bg-card px-5 py-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
        <div className="grid gap-1">
          <label htmlFor={selectId} className="text-sm font-medium">
            View
          </label>
          <select id={selectId} value={inside} onChange={(e) => enter(e.target.value)} className="h-10 rounded-full border border-input bg-background px-4 text-sm">
            <option value="">Whole Plan From Above</option>
            {plan.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                Standing in {r.name}
              </option>
            ))}
          </select>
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
        <Canvas shadows camera={{ position: cameraPosition, fov: cameraFov, near: 0.05, far: 500 }} gl={{ preserveDrawingBuffer: true }}>
          <CameraRig position={cameraPosition} fov={cameraFov} lookAt={lookAt} />
          <color attach="background" args={["#f4efe7"]} />
          <ambientLight intensity={1.0} />
          <hemisphereLight args={["#ffffff", "#d9cfbf", 1.1]} />
          <directionalLight position={[centre.x + span, span * 1.5, centre.z + span * 0.5]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span} shadow-camera-bottom={-span} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centre.x, -0.01, centre.z]} receiveShadow>
            <planeGeometry args={[span * 4, span * 4]} />
            <meshStandardMaterial color="#ebe5da" />
          </mesh>
          {plan.rooms.map((r) => (
            <group key={r.id}>
              <Floor room={r} />
              {labels && !walk ? <Label text={r.name} position={[m(r.x + r.width / 2), 0.4, m(r.y + r.depth / 2)]} dark height={labelHeight} /> : null}
            </group>
          ))}
          <Walls plan={plan} />
          {spots.map((b) => (
            <group key={b.key} position={[m(b.x), m(b.heightMm) / 2, m(b.y)]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[m(b.turned ? b.depthMm : b.widthMm), m(b.heightMm), m(b.turned ? b.widthMm : b.depthMm)]} />
                <meshStandardMaterial color="#9a8c78" />
              </mesh>
              {labels ? <Label text={b.name} position={[0, m(b.heightMm) / 2 + (walk ? 0.2 : labelHeight * 0.8), 0]} height={walk ? 0.14 : labelHeight * 0.8} /> : null}
            </group>
          ))}
          {pieces.map((piece) => (
            <group key={piece.id}>
              <PieceBlock piece={piece} picked={picked?.id === piece.id} onPick={(p) => setPicked((current) => (current?.id === p.id ? null : p))} />
              {labels ? <Label text={piece.name} position={[m(piece.x), m(Math.max(10, piece.size.heightMm)) + (walk ? 0.2 : labelHeight * 0.8), m(piece.y)]} height={walk ? 0.14 : labelHeight * 0.8} /> : null}
            </group>
          ))}
          {walk ? null : <OrbitControls key="overview" target={[centre.x, 0.5, centre.z]} maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={span * 4} />}
        </Canvas>
      </div>
      {pieces.length ? (
        <p role="status" className="mt-3 min-h-6 text-sm">
          {picked ? (
            <>
              <span className="font-medium">{picked.name}</span>: {picked.productName}
              {picked.size.sized ? `, ${m(picked.size.widthMm)} m by ${m(picked.size.depthMm)} m, ${m(picked.size.heightMm)} m high` : ", no size on file"}
            </>
          ) : (
            <span className="text-muted-foreground">Click a block to see which product it is.</span>
          )}
        </p>
      ) : null}
      {walk ? (
        <div role="group" aria-label="Walk controls" className="mt-4 inline-flex max-w-full flex-wrap gap-1 rounded-3xl bg-card p-1.5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:rounded-full">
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
