// Measurements taken on site are typed in metres and stored as whole millimetres. Pure, so it can be tested.

export const MIN_MEASURE_MM = 10;
export const MAX_MEASURE_MM = 100_000;

/**
 * Reads what a designer types for a measurement, in metres, and returns millimetres.
 * Accepts "4.2", "4,2", "4.2 m", "4.2m" and " 4.25 ". Returns null for anything else, or outside 0.01 m to 100 m.
 */
export function parseMetres(input: string): number | null {
  const cleaned = input.trim().toLowerCase().replace(/\s*(m|metres|meters|metre|meter)$/, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(cleaned)) return null;
  const mm = Math.round(Number(cleaned) * 1000);
  return mm >= MIN_MEASURE_MM && mm <= MAX_MEASURE_MM ? mm : null;
}

/** Millimetres to metres as a short string, for example 4200 to "4.2". */
export function mmToMetresText(mm: number) {
  return String(Number((mm / 1000).toFixed(3)));
}

/** How a measurement reads in the timeline, for example "Window width: 1.8 m". */
export function formatMeasurement(m: { label: string; valueMm: number }) {
  return `${m.label}: ${mmToMetresText(m.valueMm)} m`;
}

export type RoomDimension = "length" | "width" | "height";

/** Works out which room dimension a label describes, or null if it is something else (a window, a wall run). */
export function dimensionFromLabel(label: string): RoomDimension | null {
  const l = label.toLowerCase();
  if (/\b(window|door|bench|wall|nook|robe|island|opening|niche|sill|splash)\b/.test(l)) return null;
  if (/\b(height|ceiling|high|tall)\b/.test(l)) return "height";
  if (/\b(width|wide|breadth|across)\b/.test(l)) return "width";
  if (/\b(length|long|depth|deep)\b/.test(l)) return "length";
  return null;
}

/**
 * Room sizes from the measurements tagged to each room. Only labels that clearly name a room dimension count,
 * and the latest one wins when the same dimension was measured twice.
 */
export function dimensionsByRoom(items: { roomName: string | null; measurement: { label: string; valueMm: number } | null }[]) {
  const out = new Map<string, Partial<Record<RoomDimension, number>>>();
  for (const item of items) {
    if (!item.roomName || !item.measurement) continue;
    const dim = dimensionFromLabel(item.measurement.label);
    if (!dim) continue;
    const key = item.roomName.trim().toLowerCase();
    out.set(key, { ...out.get(key), [dim]: item.measurement.valueMm });
  }
  return out;
}
