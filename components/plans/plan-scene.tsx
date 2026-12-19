"use client";

import { type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { CanvasTexture, LinearFilter, Shape, SRGBColorSpace, TextureLoader, type Texture } from "three";
import type { SceneFurniture, SceneModel, SceneRoom } from "@/lib/plans/scene";

// The 3D scene for a floor plan: lights, floors, walls and furniture, drawn from a scene model built by
// buildSceneModel in lib/plans/scene.ts. It has no camera or controls of its own, so it can sit inside any
// React Three Fiber canvas: the studio's 3D view, the client walkthrough and the photo tour all use it.

export type PlanSceneProps = {
  model: SceneModel;
  // Room names and furniture names floating in the scene.
  showLabels?: boolean;
  // Smaller labels close to eye height, for walking through.
  walking?: boolean;
  pickedId?: string | null;
  onPick?: (piece: SceneFurniture) => void;
};

function Floor({ room }: { room: SceneRoom }) {
  const shape = useMemo(() => {
    const made = new Shape();
    room.outline.forEach(([x, z], i) => (i === 0 ? made.moveTo(x, -z) : made.lineTo(x, -z)));
    made.closePath();
    return made;
  }, [room.outline]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <shapeGeometry args={[shape]} />
      <meshStandardMaterial color="#d8c4a4" />
    </mesh>
  );
}

// A text label that always faces the camera. It is drawn onto a small image inside the 3D scene,
// so nothing is added to the page outside the canvas.
export function Label({ text, position, dark, height }: { text: string; position: [number, number, number]; dark?: boolean; height: number }) {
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

// A picture from our own site, such as a product photo. Only addresses starting with / are loaded, so the view
// can still be captured for a render. A picture that fails to load simply leaves the surface plain.
export function useOwnImage(url: string | null) {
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

// A piece as a plain block at its true width, depth and height, in its own colour.
function PieceBlock({ piece, onPick, picked }: { piece: SceneFurniture; onPick?: (piece: SceneFurniture) => void; picked: boolean }) {
  const top = useOwnImage(piece.imageUrl);
  const colour = picked ? "#c4453f" : piece.colour;
  return (
    <group position={[piece.position[0], piece.height / 2, piece.position[2]]} rotation={[0, piece.rotationY, 0]}>
      <mesh
        castShadow={!piece.flat}
        receiveShadow
        onClick={
          onPick
            ? (e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                onPick(piece);
              }
            : undefined
        }
      >
        <boxGeometry args={[piece.width, piece.height, piece.depth]} />
        {/* Box faces in order: right, left, top, bottom, front, back. */}
        {[0, 1, 2, 3, 4, 5].map((face) => (
          <meshStandardMaterial key={face} attach={`material-${face}`} color={face === 2 && top && !picked ? "#ffffff" : colour} map={face === 2 && !picked ? top : null} transparent={!piece.sized} opacity={piece.sized ? 1 : 0.6} />
        ))}
      </mesh>
    </group>
  );
}

export function PlanScene({ model, showLabels = false, walking = false, pickedId = null, onPick }: PlanSceneProps) {
  const { centre, span } = model;
  // Labels grow with the plan so they stay readable from above.
  const labelHeight = Math.max(0.3, span * 0.045);
  return (
    <>
      <color attach="background" args={["#f4efe7"]} />
      <ambientLight intensity={1.0} />
      <hemisphereLight args={["#ffffff", "#d9cfbf", 1.1]} />
      <directionalLight position={[centre[0] + span, span * 1.5, centre[1] + span * 0.5]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span} shadow-camera-bottom={-span} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centre[0], -0.01, centre[1]]} receiveShadow>
        <planeGeometry args={[span * 4, span * 4]} />
        <meshStandardMaterial color="#ebe5da" />
      </mesh>
      {model.rooms.map((r) => (
        <group key={r.id}>
          <Floor room={r} />
          {showLabels && !walking ? <Label text={r.name} position={[r.centre[0], 0.4, r.centre[1]]} dark height={labelHeight} /> : null}
        </group>
      ))}
      {model.walls.map((w) => (
        <mesh key={w.key} position={w.position} rotation={[0, w.rotationY, 0]} castShadow receiveShadow>
          <boxGeometry args={w.size} />
          <meshStandardMaterial color={w.external ? "#f3eee6" : "#fdfbf7"} />
        </mesh>
      ))}
      {model.furniture.map((piece) => (
        <group key={piece.id}>
          {piece.placed ? (
            <PieceBlock piece={piece} picked={pickedId === piece.id} onPick={onPick} />
          ) : (
            <mesh position={[piece.position[0], piece.height / 2, piece.position[2]]} rotation={[0, piece.rotationY, 0]} castShadow receiveShadow>
              <boxGeometry args={[piece.width, piece.height, piece.depth]} />
              <meshStandardMaterial color={piece.colour} />
            </mesh>
          )}
          {showLabels ? <Label text={piece.name} position={[piece.position[0], piece.height + (walking ? 0.2 : labelHeight * 0.8), piece.position[2]]} height={walking ? 0.14 : labelHeight * 0.8} /> : null}
        </group>
      ))}
    </>
  );
}
