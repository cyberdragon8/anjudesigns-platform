import { snap, tidyPlan, wallLength, type Opening, type PlanGeometry, type PlanRoom, type Wall } from "./geometry";

// Turns what the model saw on a plan into editable geometry.
//
// The model describes each room as a rectangle on a 0 to 1000 grid over the image, with its real
// dimensions where the plan prints them. From those we work out the scale, lay the rooms out in
// millimetres and draw a wall along every room edge. An edge shared by two rooms is an internal wall.
// This is a starting point for the designer to correct, not a survey.

export type ExtractedPlan = {
  rooms: { name: string; x: number; y: number; width: number; height: number; lengthM: number | null; widthM: number | null }[];
  openings: { type: "door" | "window"; x: number; y: number; widthM: number | null }[];
  ceilingHeightM: number | null;
  // Real width of the whole drawing in metres, if the plan states an overall dimension.
  overallWidthM: number | null;
};

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
};

export function geometryFromExtraction(extracted: ExtractedPlan): { plan: PlanGeometry; scaleKnown: boolean } {
  const rects = extracted.rooms.filter((r) => r.width > 5 && r.height > 5 && r.name.trim());

  // Millimetres per grid unit, from every room that has printed dimensions. The longer printed
  // dimension is matched to the longer side as drawn.
  const samples: number[] = [];
  for (const r of rects) {
    if (r.lengthM && r.widthM && r.lengthM > 0.5 && r.widthM > 0.5) {
      const longReal = Math.max(r.lengthM, r.widthM) * 1000;
      const shortReal = Math.min(r.lengthM, r.widthM) * 1000;
      samples.push(longReal / Math.max(r.width, r.height), shortReal / Math.min(r.width, r.height));
    }
  }
  const drawnWidth = rects.length ? Math.max(...rects.map((r) => r.x + r.width)) - Math.min(...rects.map((r) => r.x)) : 0;
  if (!samples.length && extracted.overallWidthM && drawnWidth > 0) samples.push((extracted.overallWidthM * 1000) / drawnWidth);
  const measured = median(samples);
  // With nothing printed on the plan, assume a typical house so the designer has something to rescale.
  const scale = measured ?? (drawnWidth > 0 ? 15_000 / drawnWidth : 15);

  const originX = rects.length ? Math.min(...rects.map((r) => r.x)) : 0;
  const originY = rects.length ? Math.min(...rects.map((r) => r.y)) : 0;
  const toMm = (v: number, origin: number) => snap((v - origin) * scale, 50);

  const rooms: PlanRoom[] = rects.slice(0, 80).map((r, i) => {
    const x = toMm(r.x, originX);
    const y = toMm(r.y, originY);
    return { id: `r${i + 1}`, name: r.name.trim().slice(0, 80), roomId: null, x, y, width: Math.max(300, toMm(r.x + r.width, originX) - x), depth: Math.max(300, toMm(r.y + r.height, originY) - y) };
  });

  // Every room edge becomes a wall segment. Segments on the same line are split at each other's ends,
  // then counted: a stretch used by two rooms is internal, by one is external.
  type Edge = { horizontal: boolean; line: number; from: number; to: number };
  const edges: Edge[] = rooms.flatMap((r) => [
    { horizontal: true, line: r.y, from: r.x, to: r.x + r.width },
    { horizontal: true, line: r.y + r.depth, from: r.x, to: r.x + r.width },
    { horizontal: false, line: r.x, from: r.y, to: r.y + r.depth },
    { horizontal: false, line: r.x + r.width, from: r.y, to: r.y + r.depth },
  ]);
  const groups = new Map<string, Edge[]>();
  // Edges within 150 mm of each other are treated as the same wall line.
  for (const e of edges) {
    const key = `${e.horizontal ? "h" : "v"}${Math.round(e.line / 150)}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const walls: Wall[] = [];
  for (const group of groups.values()) {
    const line = snap(median(group.map((e) => e.line))!, 50);
    const cuts = [...new Set(group.flatMap((e) => [e.from, e.to]))].sort((a, b) => a - b);
    let run: { from: number; to: number; external: boolean } | null = null;
    const flush = () => {
      if (run && run.to - run.from >= 100) {
        const { from, to, external } = run;
        walls.push({ id: `w${walls.length + 1}`, x1: group[0].horizontal ? from : line, y1: group[0].horizontal ? line : from, x2: group[0].horizontal ? to : line, y2: group[0].horizontal ? line : to, thickness: external ? 230 : 90, external });
      }
      run = null;
    };
    for (let i = 0; i < cuts.length - 1; i++) {
      const from = cuts[i];
      const to = cuts[i + 1];
      const users = group.filter((e) => e.from <= from && e.to >= to).length;
      if (!users) {
        flush();
        continue;
      }
      const external = users === 1;
      if (run && run.external === external && run.to === from) run.to = to;
      else {
        flush();
        run = { from, to, external };
      }
    }
    flush();
  }

  // Each door or window is attached to the nearest wall.
  const openings: Opening[] = [];
  for (const o of extracted.openings.slice(0, 200)) {
    const px = (o.x - originX) * scale;
    const py = (o.y - originY) * scale;
    let best: { wall: Wall; distance: number; along: number } | null = null;
    for (const wall of walls) {
      const length = wallLength(wall);
      const t = Math.max(0, Math.min(1, ((px - wall.x1) * (wall.x2 - wall.x1) + (py - wall.y1) * (wall.y2 - wall.y1)) / (length * length)));
      const distance = Math.hypot(px - (wall.x1 + t * (wall.x2 - wall.x1)), py - (wall.y1 + t * (wall.y2 - wall.y1)));
      if (!best || distance < best.distance) best = { wall, distance, along: t * length };
    }
    if (!best || best.distance > 1500) continue;
    const width = Math.max(600, Math.min(4000, snap((o.widthM ?? (o.type === "door" ? 0.82 : 1.5)) * 1000, 10)));
    openings.push({ id: `o${openings.length + 1}`, wallId: best.wall.id, type: o.type, offset: Math.max(0, snap(best.along - width / 2, 10)), width, head: o.type === "door" ? 2040 : 2100, sill: o.type === "door" ? 0 : 900 });
  }

  const ceiling = extracted.ceilingHeightM && extracted.ceilingHeightM >= 1.8 && extracted.ceilingHeightM <= 8 ? Math.round(extracted.ceilingHeightM * 1000) : 2700;
  return { plan: tidyPlan({ ceilingHeight: ceiling, walls, openings, rooms }), scaleKnown: measured !== null };
}
