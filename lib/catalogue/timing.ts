// Server timing for catalogue searches, written to the server log when CATALOGUE_TIMING=1. Off by default.
// One line per search, for example: [catalogue] "oak table" embed 412ms (model), text 24ms, look 31ms, cards 18ms.

export const timingOn = () => process.env.CATALOGUE_TIMING === "1";

export type Timings = { label: string; parts: string[]; at: number };

export function startTimings(label: string): Timings | null {
  return timingOn() ? { label, parts: [], at: performance.now() } : null;
}

/** Runs a step and notes how long it took. */
export async function timed<T>(timings: Timings | null | undefined, part: string, run: () => Promise<T>, note?: (value: T) => string | null): Promise<T> {
  if (!timings) return run();
  const start = performance.now();
  const value = await run();
  const extra = note?.(value);
  timings.parts.push(`${part} ${Math.round(performance.now() - start)}ms${extra ? ` (${extra})` : ""}`);
  return value;
}

export function logTimings(timings: Timings | null | undefined, suffix?: string) {
  if (!timings) return;
  console.log(`[catalogue] ${timings.label} ${timings.parts.join(", ")}; total ${Math.round(performance.now() - timings.at)}ms${suffix ? ` ${suffix}` : ""}`);
}
