// Will a product arrive in time? Pure, so it can be tested without a database.
// Dates are plain YYYY-MM-DD calendar dates, the same as a project's target date.

const DAY = 24 * 60 * 60 * 1000;

// Today's calendar date in Brisbane, where the studio works.
export function todayInBrisbane(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export type Arrival = { arrives: string; late: boolean; daysLate: number };

// Ordered today, when would it arrive, and is that after the target date?
// Returns null when the supplier's lead time or the project's target date is not known.
export function arrivalCheck(input: { leadTimeDays: number | null; targetDate: string | null; today: string }): Arrival | null {
  if (input.leadTimeDays == null || input.leadTimeDays < 0 || !input.targetDate) return null;
  const arrives = addDays(input.today, input.leadTimeDays);
  const daysLate = Math.round((Date.parse(`${arrives}T00:00:00Z`) - Date.parse(`${input.targetDate}T00:00:00Z`)) / DAY);
  return { arrives, late: daysLate > 0, daysLate: Math.max(0, daysLate) };
}

// How many items in a room have a selected product that would arrive late.
export function lateSelections(slots: { options: { selected: boolean; leadTimeDays: number | null }[] }[], targetDate: string | null, today: string): number {
  return slots.filter((slot) => {
    const chosen = slot.options.find((o) => o.selected);
    return chosen ? Boolean(arrivalCheck({ leadTimeDays: chosen.leadTimeDays, targetDate, today })?.late) : false;
  }).length;
}
