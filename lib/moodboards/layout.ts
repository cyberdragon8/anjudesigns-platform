import type { MoodboardAspect, MoodboardItem } from "@/lib/db/schema/moodboards";

// Pure layout maths for the arranged moodboard. No database and no browser APIs, so the editor, the
// presentation, the PDF and the tests all share it.

export type { MoodboardAspect, MoodboardItem };
export type BoardDoc = { aspect: MoodboardAspect; background: string; items: MoodboardItem[] };

export const BOARD_WIDTH = 1000;
export const GRID = 10;
export const MIN_SIZE = 30;
export const MAX_ITEMS = 120;

export const aspects: { value: MoodboardAspect; label: string; width: number; height: number }[] = [
  // A3 on its side, 420 by 297 mm.
  { value: "landscape", label: "Landscape A3", width: 420, height: 297 },
  // A4 upright, 210 by 297 mm.
  { value: "portrait", label: "Portrait A4", width: 210, height: 297 },
  { value: "square", label: "Square", width: 1, height: 1 },
];

export const backgrounds: { value: string; label: string }[] = [
  { value: "#f6f2ec", label: "Linen" },
  { value: "#ffffff", label: "White" },
  { value: "#e9e2d6", label: "Sand" },
  { value: "#d9ddd3", label: "Sage" },
  { value: "#2a2622", label: "Charcoal" },
];

export function boardHeight(aspect: MoodboardAspect): number {
  const preset = aspects.find((a) => a.value === aspect) ?? aspects[0];
  return Math.round((BOARD_WIDTH * preset.height) / preset.width);
}

export const snap = (value: number, grid = GRID) => Math.round(value / grid) * grid;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 10) / 10;

// Dark text on a light board, light text on a dark one.
export function inkFor(background: string): string {
  const hex = background.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return "#1a1714";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.5 ? "#1a1714" : "#f6f2ec";
}

// The size of a text label's letters, in board units: the box height shared between its lines.
export function textSize(item: Pick<MoodboardItem, "h" | "text">): number {
  const lines = Math.max(1, (item.text ?? "").split("\n").length);
  return round(item.h / (lines * 1.25));
}

// Keeps an item inside the board. An item larger than the board is pinned to the top left.
export function clampToBoard<T extends Pick<MoodboardItem, "x" | "y" | "w" | "h">>(item: T, aspect: MoodboardAspect): T {
  const height = boardHeight(aspect);
  const w = clamp(item.w, MIN_SIZE, BOARD_WIDTH);
  const h = clamp(item.h, MIN_SIZE, height);
  return { ...item, w, h, x: clamp(item.x, 0, BOARD_WIDTH - w), y: clamp(item.y, 0, height - h) };
}

// Moves the chosen items together by a distance in board units. The group stays on the board as a whole,
// so items keep their spacing when one of them reaches an edge. With snapping, the group's top left lands on the grid.
export function moveItems(items: MoodboardItem[], ids: readonly string[], dx: number, dy: number, aspect: MoodboardAspect, snapOn = false): MoodboardItem[] {
  const chosen = items.filter((i) => ids.includes(i.id));
  if (!chosen.length) return items;
  const height = boardHeight(aspect);
  const left = Math.min(...chosen.map((i) => i.x));
  const top = Math.min(...chosen.map((i) => i.y));
  const right = Math.max(...chosen.map((i) => i.x + i.w));
  const bottom = Math.max(...chosen.map((i) => i.y + i.h));
  let nx = left + dx;
  let ny = top + dy;
  if (snapOn) {
    nx = snap(nx);
    ny = snap(ny);
  }
  nx = clamp(nx, 0, Math.max(0, BOARD_WIDTH - (right - left)));
  ny = clamp(ny, 0, Math.max(0, height - (bottom - top)));
  const mx = round(nx - left);
  const my = round(ny - top);
  return items.map((i) => (ids.includes(i.id) ? { ...i, x: round(i.x + mx), y: round(i.y + my) } : i));
}

export type Corner = "nw" | "ne" | "sw" | "se";

// Resizes from a corner, keeping the opposite corner still. With keepRatio the item keeps its shape,
// which suits pictures. The result is never smaller than MIN_SIZE and never runs off the board.
export function resizeItem(item: MoodboardItem, corner: Corner, dx: number, dy: number, options: { aspect: MoodboardAspect; keepRatio?: boolean; snapOn?: boolean }): MoodboardItem {
  const height = boardHeight(options.aspect);
  const west = corner === "nw" || corner === "sw";
  const north = corner === "nw" || corner === "ne";
  // The corner that stays still.
  const anchorX = west ? item.x + item.w : item.x;
  const anchorY = north ? item.y + item.h : item.y;
  let w = item.w + (west ? -dx : dx);
  let h = item.h + (north ? -dy : dy);
  if (options.snapOn) {
    // Snap the moving edge, not the size, so edges line up with other items on the grid.
    const edgeX = snap(west ? anchorX - w : anchorX + w);
    const edgeY = snap(north ? anchorY - h : anchorY + h);
    w = west ? anchorX - edgeX : edgeX - anchorX;
    h = north ? anchorY - edgeY : edgeY - anchorY;
  }
  // How far the moving corner may go before it leaves the board.
  const maxW = west ? anchorX : BOARD_WIDTH - anchorX;
  const maxH = north ? anchorY : height - anchorY;
  if (options.keepRatio && item.w > 0 && item.h > 0) {
    const ratio = item.w / item.h;
    // Follow whichever way the pointer moved further, then fit inside the limits.
    let scale = Math.max(w / item.w, h / item.h);
    scale = Math.max(scale, MIN_SIZE / Math.min(item.w, item.h));
    scale = Math.min(scale, maxW / item.w, maxH / item.h);
    w = item.w * scale;
    h = w / ratio;
  } else {
    w = clamp(w, MIN_SIZE, Math.max(MIN_SIZE, maxW));
    h = clamp(h, MIN_SIZE, Math.max(MIN_SIZE, maxH));
  }
  w = round(w);
  h = round(h);
  return { ...item, w, h, x: round(west ? anchorX - w : anchorX), y: round(north ? anchorY - h : anchorY) };
}

// The angle, in whole degrees from -180 to 180, that points the item's top at the pointer. Snaps to 15 degrees.
export function rotationTowards(item: Pick<MoodboardItem, "x" | "y" | "w" | "h">, px: number, py: number, snapOn = false): number {
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  let degrees = (Math.atan2(px - cx, cy - py) * 180) / Math.PI;
  if (snapOn) degrees = Math.round(degrees / 15) * 15;
  degrees = Math.round(degrees);
  return degrees > 180 ? degrees - 360 : degrees <= -180 ? degrees + 360 : degrees;
}

// ----- Stacking order -----

// Renumbers z from 0 in the current stacking order, so values stay small and unique.
export function normaliseZ(items: MoodboardItem[]): MoodboardItem[] {
  const order = [...items].sort((a, b) => a.z - b.z).map((i) => i.id);
  return items.map((i) => ({ ...i, z: order.indexOf(i.id) }));
}

function restack(items: MoodboardItem[], order: string[]): MoodboardItem[] {
  return items.map((i) => ({ ...i, z: order.indexOf(i.id) }));
}

const stackOrder = (items: MoodboardItem[]) => [...items].sort((a, b) => a.z - b.z).map((i) => i.id);

// Moves each chosen item one place up, past the next item that is not chosen.
export function bringForward(items: MoodboardItem[], ids: readonly string[]): MoodboardItem[] {
  const order = stackOrder(items);
  for (let i = order.length - 2; i >= 0; i--) {
    if (ids.includes(order[i]) && !ids.includes(order[i + 1])) [order[i], order[i + 1]] = [order[i + 1], order[i]];
  }
  return restack(items, order);
}

export function sendBackward(items: MoodboardItem[], ids: readonly string[]): MoodboardItem[] {
  const order = stackOrder(items);
  for (let i = 1; i < order.length; i++) {
    if (ids.includes(order[i]) && !ids.includes(order[i - 1])) [order[i], order[i - 1]] = [order[i - 1], order[i]];
  }
  return restack(items, order);
}

export function bringToFront(items: MoodboardItem[], ids: readonly string[]): MoodboardItem[] {
  const order = stackOrder(items);
  return restack(items, [...order.filter((id) => !ids.includes(id)), ...order.filter((id) => ids.includes(id))]);
}

export function sendToBack(items: MoodboardItem[], ids: readonly string[]): MoodboardItem[] {
  const order = stackOrder(items);
  return restack(items, [...order.filter((id) => ids.includes(id)), ...order.filter((id) => !ids.includes(id))]);
}

export const removeItems = (items: MoodboardItem[], ids: readonly string[]) => normaliseZ(items.filter((i) => !ids.includes(i.id)));

// Adds an item centred on the board, on top of everything else. A second copy is nudged so both can be seen.
export function addItem(items: MoodboardItem[], item: Omit<MoodboardItem, "x" | "y" | "z"> & { x?: number; y?: number }, aspect: MoodboardAspect): MoodboardItem[] {
  const height = boardHeight(aspect);
  const offset = (items.length % 6) * 20;
  const placed = clampToBoard({ ...item, x: item.x ?? snap((BOARD_WIDTH - item.w) / 2 + offset), y: item.y ?? snap((height - item.h) / 2 + offset), z: items.length ? Math.max(...items.map((i) => i.z)) + 1 : 0 }, aspect);
  return [...items, placed];
}

// After changing the board's shape, pulls anything now off the bottom back on.
export const fitToAspect = (items: MoodboardItem[], aspect: MoodboardAspect) => items.map((i) => clampToBoard(i, aspect));

// ----- Undo and redo -----

export type History<T> = { past: T[]; present: T; future: T[] };
export const HISTORY_LIMIT = 100;

export const createHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] });

// Records a new state. Anything that was undone is forgotten, and the oldest steps drop off past the limit.
export function record<T>(history: History<T>, next: T, limit = HISTORY_LIMIT): History<T> {
  if (Object.is(next, history.present)) return history;
  const past = [...history.past, history.present];
  return { past: past.length > limit ? past.slice(past.length - limit) : past, present: next, future: [] };
}

export function undo<T>(history: History<T>): History<T> {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1), present: history.past[history.past.length - 1], future: [history.present, ...history.future] };
}

export function redo<T>(history: History<T>): History<T> {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) };
}

// ----- The starting board -----

// A first arrangement from the current inspiration: a heading, the images in a tidy grid, and the palette
// down the right side. The designer moves things from there.
export function defaultBoard(input: { title: string; imageIds: string[]; palette: { hex: string; name: string }[]; aspect?: MoodboardAspect; newId?: () => string }): BoardDoc {
  const aspect = input.aspect ?? "landscape";
  const height = boardHeight(aspect);
  const newId = input.newId ?? (() => crypto.randomUUID());
  const items: MoodboardItem[] = [];
  const margin = 40;
  const swatchColumn = input.palette.length ? 150 : 0;
  const titleH = 60;
  items.push({ id: newId(), kind: "text", refId: null, x: margin, y: margin - 10, w: 520, h: titleH, rotation: 0, z: 0, text: input.title.slice(0, 120) || "Moodboard" });

  const images = input.imageIds.slice(0, 12);
  if (images.length) {
    const top = margin + titleH + 10;
    const areaW = BOARD_WIDTH - margin * 2 - swatchColumn;
    const areaH = height - top - margin;
    const columns = images.length <= 2 ? images.length : images.length <= 4 ? 2 : images.length <= 9 ? 3 : 4;
    const rows = Math.ceil(images.length / columns);
    const gap = 16;
    const cellW = (areaW - gap * (columns - 1)) / columns;
    const cellH = (areaH - gap * (rows - 1)) / rows;
    images.forEach((refId, i) => {
      const col = i % columns;
      const row = Math.floor(i / columns);
      items.push({ id: newId(), kind: "inspiration", refId, x: round(margin + col * (cellW + gap)), y: round(top + row * (cellH + gap)), w: round(cellW), h: round(cellH), rotation: 0, z: items.length });
    });
  }

  const swatches = input.palette.slice(0, 8);
  if (swatches.length) {
    const size = Math.min(110, (height - margin * 2 - 10 * (swatches.length - 1)) / swatches.length);
    swatches.forEach((c, i) => {
      items.push({ id: newId(), kind: "swatch", refId: null, x: round(BOARD_WIDTH - margin - size), y: round(margin + i * (size + 10)), w: round(size), h: round(size), rotation: 0, z: items.length, colour: c.hex, text: c.name });
    });
  }
  return { aspect, background: backgrounds[0].value, items: items.map((i) => clampToBoard(i, aspect)) };
}
