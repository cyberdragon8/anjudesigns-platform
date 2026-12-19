"use client";

import type { Point } from "@/lib/tour/geometry";
import type { TourMap } from "@/lib/tour/view";
import { cn } from "@/lib/utils";

// A small floor plan for the tour: every room, the one you are in filled, and a wedge showing where you stand and
// which way you are looking. Rooms in the tour can be tapped to go there.
export function TourMiniPlan({ map, current, at, heading, linked, onPick, className }: { map: TourMap; current: string; at: Point | null; heading: number; linked: Set<string>; onPick?: (roomId: string) => void; className?: string }) {
  const { minX, minY, maxX, maxY } = map.bounds;
  const pad = 400;
  const width = maxX - minX + pad * 2;
  const height = maxY - minY + pad * 2;
  const unit = Math.max(width, height) / 100;
  const r = (heading * Math.PI) / 180;
  const cone = 32 * unit;
  const spread = Math.PI / 5;
  const wedge = at
    ? `M ${at.x} ${at.y} L ${at.x + Math.sin(r - spread) * cone} ${at.y - Math.cos(r - spread) * cone} A ${cone} ${cone} 0 0 1 ${at.x + Math.sin(r + spread) * cone} ${at.y - Math.cos(r + spread) * cone} Z`
    : null;
  return (
    <svg
      viewBox={`${minX - pad} ${minY - pad} ${width} ${height}`}
      className={cn("h-auto w-36 rounded-xl bg-black/45 p-1.5 backdrop-blur-md sm:w-48", className)}
      role="group"
      aria-label="Floor plan"
    >
      {map.rooms.map((room) => {
        const points = room.points.map((p) => `${p.x},${p.y}`).join(" ");
        const here = room.id === current;
        const canGo = linked.has(room.id) && !here && onPick;
        return (
          <polygon
            key={room.id}
            points={points}
            className={cn(here ? "fill-white/70" : linked.has(room.id) ? "fill-white/20" : "fill-white/5", canGo && "cursor-pointer hover:fill-white/40")}
            onClick={canGo ? () => onPick(room.id) : undefined}
          >
            <title>{canGo ? `Go to the ${room.name}` : room.name}</title>
          </polygon>
        );
      })}
      {map.walls.map(([x1, y1, x2, y2, thickness], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="white" strokeOpacity={0.9} strokeWidth={Math.max(thickness, unit * 1.2)} strokeLinecap="square" />
      ))}
      {wedge && at ? (
        <>
          <path d={wedge} fill="white" fillOpacity={0.55} />
          <circle cx={at.x} cy={at.y} r={unit * 3} fill="white" stroke="black" strokeOpacity={0.4} strokeWidth={unit * 0.8} />
        </>
      ) : null}
    </svg>
  );
}
