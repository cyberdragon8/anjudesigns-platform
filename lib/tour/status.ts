// Where each room of a photo tour stands, in words for the studio's screen. Pure.

export type PanoramaState = "not_started" | "creating" | "ready" | "out_of_date" | "failed";

export const stateLabel: Record<PanoramaState, string> = {
  not_started: "Not Started",
  creating: "Creating",
  ready: "Ready",
  out_of_date: "Out of Date",
  failed: "Could Not Be Made",
};

// A room that has been creating for longer than this has stopped, and no longer blocks a new attempt.
export const STALE_AFTER_MS = 20 * 60 * 1000;

export function panoramaState(row: { status: "generating" | "ready" | "failed" | null; startedAt: Date | null; resultPathname: string | null; inputsKey: string | null } | null, currentKey: string, now = Date.now()): PanoramaState {
  if (!row || !row.status) return "not_started";
  if (row.status === "generating") return row.startedAt && now - row.startedAt.getTime() > STALE_AFTER_MS ? "failed" : "creating";
  if (row.status === "failed") return "failed";
  if (!row.resultPathname) return "not_started";
  return row.inputsKey === currentKey ? "ready" : "out_of_date";
}

// A short fingerprint of what a room's picture is made from: its chosen products, their quantities, its finishes
// and its style. When any of these change, the fingerprint changes and the picture shows as out of date.
export function inputsKey(parts: string[]): string {
  let hash = 0x811c9dc5;
  for (const part of [...parts].sort()) {
    for (let i = 0; i < part.length; i++) {
      hash ^= part.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    hash ^= 0x1f;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
