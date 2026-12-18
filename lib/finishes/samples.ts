// How a sample moves through the studio. Pure, so the board, the server and tests agree.

export const sampleStatuses = ["requested", "ordered", "arrived", "returned"] as const;
export type SampleStatus = (typeof sampleStatuses)[number];

export const sampleStatusLabels: Record<SampleStatus, string> = { requested: "Requested", ordered: "Ordered", arrived: "Arrived", returned: "Returned" };

const order = (s: SampleStatus) => sampleStatuses.indexOf(s);

// A sample can move forward any number of steps, since a supplier sometimes sends one straight away.
// Going back is one step at a time, to correct a slip.
export function canMoveSample(from: SampleStatus, to: SampleStatus) {
  if (from === to) return false;
  return order(to) > order(from) || order(from) - order(to) === 1;
}

export const nextSampleStatus = (s: SampleStatus): SampleStatus | null => sampleStatuses[order(s) + 1] ?? null;
export const previousSampleStatus = (s: SampleStatus): SampleStatus | null => (order(s) > 0 ? sampleStatuses[order(s) - 1] : null);

// What changes on the record when a sample moves. Arriving stamps the time. Going back before arrival clears it.
export function sampleMove(from: SampleStatus, to: SampleStatus, now: Date): { status: SampleStatus; arrivedAt?: Date | null } | null {
  if (!canMoveSample(from, to)) return null;
  if (to === "arrived" && order(from) < order("arrived")) return { status: to, arrivedAt: now };
  if (order(to) < order("arrived")) return { status: to, arrivedAt: null };
  return { status: to };
}

// Whether a sample that is with the studio needs to go back soon. Dates are plain yyyy-mm-dd days.
export function dueBackState(status: SampleStatus, dueBackOn: string | null, today: string, soonDays = 3): "overdue" | "soon" | null {
  if (status !== "arrived" || !dueBackOn) return null;
  if (dueBackOn < today) return "overdue";
  const days = Math.round((Date.parse(`${dueBackOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return days <= soonDays ? "soon" : null;
}

// Today's date in Brisbane as yyyy-mm-dd, the studio's working day.
export function studioToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
