// Pure rules for the Team pages: a member's status, relative times and how long sign-in records are kept.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const INACTIVE_AFTER_DAYS = 30;
/** Sign-in records are kept for twelve months, then deleted. */
export const SIGN_IN_RETENTION_MONTHS = 12;

export type MemberStatus = "active" | "invited" | "inactive";

export const statusLabels: Record<MemberStatus, string> = {
  active: "Active",
  invited: "Invited",
  inactive: "Inactive",
};

/** The latest of several moments, ignoring missing ones. */
export function latest(...dates: (Date | null | undefined)[]): Date | null {
  let best: Date | null = null;
  for (const d of dates) if (d && (!best || d.getTime() > best.getTime())) best = d;
  return best;
}

/**
 * Invited: never signed in. Inactive: nothing for 30 days or more. Active: anyone else.
 * lastSeen is the latest of their sign ins and session activity.
 */
export function memberStatus(lastSeen: Date | null | undefined, now: Date = new Date()): MemberStatus {
  if (!lastSeen) return "invited";
  return now.getTime() - lastSeen.getTime() >= INACTIVE_AFTER_DAYS * DAY ? "inactive" : "active";
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"} ago`;

/** "just now", "5 minutes ago", "2 hours ago", "3 days ago", "2 weeks ago", "4 months ago", "1 year ago". */
export function relativeTime(date: Date | null | undefined, now: Date = new Date()): string {
  if (!date) return "never";
  const diff = Math.max(0, now.getTime() - date.getTime());
  if (diff < MINUTE) return "just now";
  if (diff < HOUR) return plural(Math.floor(diff / MINUTE), "minute");
  if (diff < DAY) return plural(Math.floor(diff / HOUR), "hour");
  if (diff < 14 * DAY) return plural(Math.floor(diff / DAY), "day");
  if (diff < 60 * DAY) return plural(Math.floor(diff / (7 * DAY)), "week");
  if (diff < 365 * DAY) return plural(Math.floor(diff / (30 * DAY)), "month");
  return plural(Math.floor(diff / (365 * DAY)), "year");
}

/** Sign-in records from before this moment are due to be deleted. */
export function signInRetentionCutoff(now: Date = new Date()): Date {
  const cutoff = new Date(now.getTime());
  cutoff.setUTCMonth(cutoff.getUTCMonth() - SIGN_IN_RETENTION_MONTHS);
  return cutoff;
}

export function isPastRetention(at: Date, now: Date = new Date()): boolean {
  return at.getTime() < signInRetentionCutoff(now).getTime();
}

/** The initials shown in a member's round avatar. */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
