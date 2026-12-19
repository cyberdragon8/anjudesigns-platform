// How the catalogue words the day a product was added or last changed. Pure functions, so they are unit tested.
// Days are counted in Brisbane time, like every other date in the studio.

const BRISBANE_OFFSET_MS = 10 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (date: Date) => Math.floor((date.getTime() + BRISBANE_OFFSET_MS) / DAY_MS);

const shortDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Brisbane" });
const longDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Brisbane" });
const yearOf = new Intl.DateTimeFormat("en-AU", { year: "numeric", timeZone: "Australia/Brisbane" });

/** How long a product counts as new, and how far back a day is given in words. */
export const NEW_FOR_DAYS = 7;

/** "Today", "Yesterday" or "3 Days Ago" within the last week, then "14 Dec", with the year once it is not this year. */
export function dayInWords(date: Date, now: Date): string {
  const days = dayNumber(now) - dayNumber(date);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < NEW_FOR_DAYS) return `${days} Days Ago`;
  return yearOf.format(date) === yearOf.format(now) ? shortDate.format(date) : longDate.format(date);
}

export type ProductDates = {
  /** "Added 3 Days Ago". */
  added: string;
  /** "Updated 17 Dec", only when the last change came more than a day after the product was added. */
  updated: string | null;
  /** Both dates in full, for a tooltip. */
  title: string;
  /** Added in the last seven days. */
  isNew: boolean;
};

export function productDates(createdAt: Date, updatedAt: Date | null, now: Date): ProductDates {
  const changed = updatedAt && updatedAt.getTime() - createdAt.getTime() > DAY_MS ? updatedAt : null;
  return {
    added: `Added ${dayInWords(createdAt, now)}`,
    updated: changed ? `Updated ${dayInWords(changed, now)}` : null,
    title: `Added ${longDate.format(createdAt)}${changed ? `, updated ${longDate.format(changed)}` : ""}`,
    isNew: now.getTime() - createdAt.getTime() < NEW_FOR_DAYS * DAY_MS,
  };
}
