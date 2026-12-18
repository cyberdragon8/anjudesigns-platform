// Public holidays in Queensland, for the days payment reminders stay quiet. A small table kept in code: add the
// next year's dates each December. The Royal Queensland Show day is the Brisbane one.

export const queenslandHolidays: Record<string, string> = {
  "2026-01-01": "New Year's Day",
  "2026-01-26": "Australia Day",
  "2026-04-03": "Good Friday",
  "2026-04-04": "Easter Saturday",
  "2026-04-05": "Easter Sunday",
  "2026-04-06": "Easter Monday",
  "2026-04-25": "Anzac Day",
  "2026-05-04": "Labour Day",
  "2026-08-12": "Royal Queensland Show",
  "2026-10-05": "King's Birthday",
  "2026-12-25": "Christmas Day",
  "2026-12-26": "Boxing Day",
  "2026-12-28": "Boxing Day Holiday",
  "2027-01-01": "New Year's Day",
  "2027-01-26": "Australia Day",
  "2027-03-26": "Good Friday",
  "2027-03-27": "Easter Saturday",
  "2027-03-28": "Easter Sunday",
  "2027-03-29": "Easter Monday",
  "2027-04-25": "Anzac Day",
  "2027-04-26": "Anzac Day Holiday",
  "2027-05-03": "Labour Day",
  "2027-08-11": "Royal Queensland Show",
  "2027-10-04": "King's Birthday",
  "2027-12-25": "Christmas Day",
  "2027-12-26": "Boxing Day",
  "2027-12-27": "Christmas Day Holiday",
  "2027-12-28": "Boxing Day Holiday",
  "2028-01-01": "New Year's Day",
  "2028-01-03": "New Year's Day Holiday",
  "2028-01-26": "Australia Day",
};

/** The last day the table covers. Past this, only weekends are known. */
export const holidaysKnownUntil = Object.keys(queenslandHolidays).sort().at(-1)!;

export const holidayName = (date: string): string | null => queenslandHolidays[date] ?? null;

export function isWeekend(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

/** A day reminders can go out: Monday to Friday and not a Queensland public holiday. */
export const isBusinessDay = (date: string) => !isWeekend(date) && !holidayName(date);
