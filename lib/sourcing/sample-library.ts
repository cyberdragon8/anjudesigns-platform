// Where a physical sample is and how it moves. Pure, so the pages, the server and the tests agree.
// Dates are plain yyyy-mm-dd days in the studio's working day.

export const sampleLocations = ["in_studio", "with_client", "with_supplier", "lost"] as const;
export type SampleLocation = (typeof sampleLocations)[number];
export const sampleLocationLabels: Record<SampleLocation, string> = { in_studio: "In Studio", with_client: "With Client", with_supplier: "With Supplier", lost: "Lost" };

export const sampleActions = ["check_out", "check_in", "to_supplier", "lost", "found"] as const;
export type SampleAction = (typeof sampleActions)[number];
export const sampleActionLabels: Record<SampleAction, string> = { check_out: "Check Out", check_in: "Check In", to_supplier: "Send to Supplier", lost: "Mark Lost", found: "Mark Found" };

/** How a move reads in a sample's history. */
export const sampleEventText: Record<SampleAction | "added", string> = {
  added: "Added to the library",
  check_out: "Checked out to a client",
  check_in: "Checked in to the studio",
  to_supplier: "Sent back to the supplier",
  lost: "Marked lost",
  found: "Found and back in the studio",
};

const moves: Record<SampleAction, { from: readonly SampleLocation[]; to: SampleLocation }> = {
  // A sample goes out from the studio. One already out is checked in first, so its history stays true.
  check_out: { from: ["in_studio"], to: "with_client" },
  check_in: { from: ["with_client", "with_supplier"], to: "in_studio" },
  to_supplier: { from: ["in_studio"], to: "with_supplier" },
  lost: { from: ["in_studio", "with_client", "with_supplier"], to: "lost" },
  found: { from: ["lost"], to: "in_studio" },
};

/** The moves offered for a sample where it is now. */
export function actionsFrom(location: SampleLocation): SampleAction[] {
  return sampleActions.filter((a) => moves[a].from.includes(location));
}

export type SampleHolding = { location: SampleLocation; projectId: string | null; clientId: string | null; checkedOutAt: Date | null; dueBackOn: string | null };

/**
 * What changes on the record when a sample moves, or null when the move is not allowed from where it is.
 * Checking out records who has it and when it is due back. Coming back to the studio clears both.
 */
export function sampleTransition(from: SampleLocation, action: SampleAction, input: { projectId?: string | null; clientId?: string | null; dueBackOn?: string | null; now: Date }): SampleHolding | null {
  const move = moves[action];
  if (!move.from.includes(from)) return null;
  if (action === "check_out") {
    // A sample goes out to someone. Without a project there is nobody to chase.
    if (!input.projectId) return null;
    return { location: "with_client", projectId: input.projectId, clientId: input.clientId ?? null, checkedOutAt: input.now, dueBackOn: input.dueBackOn || null };
  }
  if (action === "to_supplier") return { location: "with_supplier", projectId: null, clientId: null, checkedOutAt: input.now, dueBackOn: input.dueBackOn || null };
  // Lost keeps who had it last, so there is someone to ask.
  if (action === "lost") return { location: "lost", projectId: input.projectId ?? null, clientId: input.clientId ?? null, checkedOutAt: null, dueBackOn: null };
  return { location: "in_studio", projectId: null, clientId: null, checkedOutAt: null, dueBackOn: null };
}

export type DueState = "overdue" | "soon" | null;

/** Whether a sample that is out needs chasing. Samples in the studio or lost are never due. */
export function sampleDueState(location: SampleLocation, dueBackOn: string | null, today: string, soonDays = 3): DueState {
  if ((location !== "with_client" && location !== "with_supplier") || !dueBackOn) return null;
  if (dueBackOn < today) return "overdue";
  const days = Math.round((Date.parse(`${dueBackOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return days <= soonDays ? "soon" : null;
}

/** How many days past its due date, for "3 days overdue". Zero when it is not overdue. */
export function daysOverdue(dueBackOn: string | null, today: string): number {
  if (!dueBackOn || dueBackOn >= today) return 0;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueBackOn}T00:00:00Z`)) / 86_400_000);
}

/**
 * The next short code to write on a sample, such as S-015, one past the highest already used.
 * Codes that do not follow the pattern are left alone.
 */
export function nextSampleLabel(existing: (string | null)[]): string {
  const highest = existing.reduce((max, label) => {
    const n = label?.trim().match(/^S-(\d{1,6})$/i)?.[1];
    return n ? Math.max(max, Number(n)) : max;
  }, 0);
  return `S-${String(highest + 1).padStart(3, "0")}`;
}

/** A label is tidied to capitals with no spaces around it. */
export const tidyLabel = (value: string) => value.trim().toUpperCase().replace(/\s+/g, " ");
