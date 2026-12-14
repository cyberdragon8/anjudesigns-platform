"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useId, useMemo, useState } from "react";
import { CanvasTexture, LinearFilter, type PerspectiveCamera } from "three";
import { planBounds, wallLength, wallPieces, type PlanGeometry } from "@/lib/plans/geometry";

export type FurnitureBlock = { planRoomId: string; name: string; widthMm: number; depthMm: number; heightMm: number };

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

// Places each room's furniture as plain blocks at true size, in rows inside the room. A layout guide, not a design.
function layout(plan: PlanGeometry, furniture: FurnitureBlock[]) {
  const placed: (FurnitureBlock & { x: number; z: number })[] = [];
  for (const room of plan.rooms) {
    const items = furniture.filter((f) => f.planRoomId === room.id);
    const gap = 350;
    let x = room.x + gap;
    let y = room.y + gap;
    let rowDepth = 0;
    for (const item of items) {
      if (x + item.widthMm > room.x + room.width - gap / 2 && x > room.x + gap) {
        x = room.x + gap;
        y += rowDepth + gap;
        rowDepth = 0;
      }
      placed.push({ ...item, x: x + item.widthMm / 2, z: y + item.depthMm / 2 });
      x += item.widthMm + gap;
      rowDepth = Math.max(rowDepth, item.depthMm);
    }
  }
  return placed;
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

// Moves the camera when the view changes, rather than rebuilding the whole scene.
function CameraRig({ position, fov }: { position: [number, number, number]; fov: number }) {
  const getState = useThree((state) => state.get);
  const [x, y, z] = position;
  useEffect(() => {
    // Three.js cameras are changed in place. The current one is read from the scene at the time of the change.
    const camera = getState().camera as PerspectiveCamera;
    camera.position.set(x, y, z);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }, [getState, x, y, z, fov]);
  return null;
}

export default function PlanViewer({ plan, furniture }: { plan: PlanGeometry; furniture: FurnitureBlock[] }) {
  const selectId = useId();
  const [inside, setInside] = useState("");
  const [labels, setLabels] = useState(true);
  const bounds = planBounds(plan);
  const centre = { x: m((bounds.minX + bounds.maxX) / 2), z: m((bounds.minY + bounds.maxY) / 2) };
  const span = Math.max(m(bounds.maxX - bounds.minX), m(bounds.maxY - bounds.minY), 4);
  const blocks = useMemo(() => layout(plan, furniture), [plan, furniture]);
  const room = plan.rooms.find((r) => r.id === inside);
  // Inside a room the camera sits at standing eye height and turns on the spot.
  const eye = room ? { x: m(room.x + room.width / 2), z: m(room.y + room.depth / 2) } : null;

  const cameraPosition: [number, number, number] = eye ? [eye.x, 1.6, eye.z] : [centre.x + span * 0.55, span * 1.15, centre.z + span * 1.0];
  const cameraFov = eye ? 70 : 45;
  // Labels grow with the plan so they stay readable from above.
  const labelHeight = Math.max(0.3, span * 0.045);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="grid gap-1">
          <label htmlFor={selectId} className="text-sm font-medium">
            View
          </label>
          <select id={selectId} value={inside} onChange={(e) => setInside(e.target.value)} className="h-9 rounded-md border border-input bg-card px-3 text-sm">
            <option value="">Whole Plan From Above</option>
            {plan.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                Standing in {r.name}
              </option>
            ))}
          </select>
        </div>
        <label className="flex h-9 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--foreground)]" checked={labels} onChange={(e) => setLabels(e.target.checked)} />
          Show Labels
        </label>
        <p className="text-sm text-muted-foreground">{eye ? "Drag to look around." : "Drag to turn, pinch or scroll to zoom, two fingers or right drag to move."}</p>
      </div>
      <div className="aspect-[4/3] w-full border border-border bg-[#f1ebe2] sm:aspect-[16/9]" role="img" aria-label={`3D view of the plan${room ? `, standing in ${room.name}` : " from above"}`}>
        <Canvas shadows camera={{ position: cameraPosition, fov: cameraFov, near: 0.05, far: 500 }} gl={{ preserveDrawingBuffer: true }}>
          <CameraRig position={cameraPosition} fov={cameraFov} />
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
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[m(r.x + r.width / 2), 0, m(r.y + r.depth / 2)]} receiveShadow>
                <planeGeometry args={[m(r.width), m(r.depth)]} />
                <meshStandardMaterial color="#d8c4a4" />
              </mesh>
              {labels && !eye ? (
                <Label text={r.name} position={[m(r.x + r.width / 2), 0.4, m(r.y + r.depth / 2)]} dark height={labelHeight} />
              ) : null}
            </group>
          ))}
          <Walls plan={plan} />
          {blocks.map((b, i) => (
            <group key={i} position={[m(b.x), m(b.heightMm) / 2, m(b.z)]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[m(b.widthMm), m(b.heightMm), m(b.depthMm)]} />
                <meshStandardMaterial color="#9a8c78" />
              </mesh>
              {labels ? (
                <Label text={b.name} position={[0, m(b.heightMm) / 2 + labelHeight * 0.8, 0]} height={eye ? 0.14 : labelHeight * 0.8} />
              ) : null}
            </group>
          ))}
          {eye ? (
            <OrbitControls key={`in-${inside}`} target={[eye.x + 0.01, 1.6, eye.z]} enableZoom={false} enablePan={false} rotateSpeed={-0.4} />
          ) : (
            <OrbitControls key="overview" target={[centre.x, 0.5, centre.z]} maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={span * 4} />
          )}
        </Canvas>
      </div>
    </div>
  );
}
