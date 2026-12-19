"use client";

import { useMemo } from "react";
import { BackSide, Shape } from "three";
import { wallLength, wallPieces, type PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";

// The 3D model a panorama is captured from.
//
// This is a small stand in for the shared plan scene. When `<PlanScene>` from components/plans/plan-scene.tsx is
// available, replace the body of `TourScene` with `return <PlanScene plan={plan} pieces={pieces} />;` and keep the
// ceiling and the sky below, which only the photo tour needs.

const m = (mm: number) => mm / 1000;

export type TourSceneProps = { plan: PlanGeometry; pieces: Piece[] };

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
            <mesh key={`${wall.id}-${i}`} position={[m(wall.x1 + ux * mid), m((piece.bottom + piece.top) / 2), m(wall.y1 + uy * mid)]} rotation={[0, angle, 0]}>
              <boxGeometry args={[m(piece.end - piece.start), m(piece.top - piece.bottom), m(wall.thickness)]} />
              <meshStandardMaterial color="#f4f1ec" />
            </mesh>
          );
        });
      })}
    </>
  );
}

function roomShape(room: PlanGeometry["rooms"][number]) {
  const shape = new Shape();
  const points = room.outline ?? [
    [room.x, room.y],
    [room.x + room.width, room.y],
    [room.x + room.width, room.y + room.depth],
    [room.x, room.y + room.depth],
  ];
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(m(x), -m(y)) : shape.lineTo(m(x), -m(y))));
  shape.closePath();
  return shape;
}

// A room's floor and ceiling, in its true shape.
function FloorAndCeiling({ room, ceiling }: { room: PlanGeometry["rooms"][number]; ceiling: number }) {
  const shape = useMemo(() => roomShape(room), [room]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color="#c9b190" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, m(ceiling), 0]}>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color="#fbfaf7" side={BackSide} />
      </mesh>
    </>
  );
}

// A placed product as a plain block at its true size. Rugs are thin, so they read as a rug on the floor.
function Block({ piece }: { piece: Piece }) {
  const height = Math.max(10, piece.size.heightMm);
  return (
    <mesh position={[m(piece.x), m(height) / 2, m(piece.y)]} rotation={[0, (-piece.rotation * Math.PI) / 180, 0]}>
      <boxGeometry args={[m(piece.size.widthMm), m(height), m(piece.size.depthMm)]} />
      <meshStandardMaterial color={piece.colour} />
    </mesh>
  );
}

export function TourScene({ plan, pieces }: TourSceneProps) {
  return (
    <>
      {plan.rooms.map((room) => (
        <FloorAndCeiling key={room.id} room={room} ceiling={plan.ceilingHeight} />
      ))}
      <Walls plan={plan} />
      {pieces.map((piece) => (
        <Block key={piece.id} piece={piece} />
      ))}
    </>
  );
}

// Even, soft light for the capture, and a pale sky that shows through windows and doorways to the outside.
export function TourLighting() {
  return (
    <>
      <color attach="background" args={["#cfe0ee"]} />
      <ambientLight intensity={1.1} />
      <hemisphereLight args={["#ffffff", "#d8cdbb", 1.2]} />
      <directionalLight position={[8, 12, 4]} intensity={0.9} />
    </>
  );
}
