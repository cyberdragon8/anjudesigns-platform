// Pure logic for presenting live: join codes, who counts as following, and how often to ask for the presenter's
// screen. No database and no server-only imports, so it can be unit tested and run in the browser.

export const CODE_LENGTH = 6;

// A live session stops accepting followers after this long, even if the designer never pressed End Session.
export const LIVE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

// A follower counts as following while their phone has asked for the screen within this window.
export const FOLLOWING_WINDOW_MS = 15_000;

// A follower's last seen time is written at most this often, so a phone polling every second does not write every second.
export const HEARTBEAT_EVERY_MS = 5_000;

// A six digit code, easy to read out across a room. randomInt is passed in so tests can control it.
// Leading zeros are kept: "042917" is a valid code.
export function joinCode(randomInt: (max: number) => number): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += String(randomInt(10));
  return code;
}

// Takes whatever was typed ("482 913", "482-913", " 482913 ") and returns the six digits, or null.
export function normaliseCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const digits = input.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

// "482913" shown as "482 913".
export const displayCode = (code: string) => (code.length === CODE_LENGTH ? `${code.slice(0, 3)} ${code.slice(3)}` : code);

export function isLive(session: { endedAt: Date | null; startedAt: Date }, now = new Date()): boolean {
  return !session.endedAt && now.getTime() - session.startedAt.getTime() < LIVE_MAX_AGE_MS;
}

export function countFollowers(viewers: { lastSeenAt: Date }[], now = new Date()): number {
  return viewers.filter((v) => now.getTime() - v.lastSeenAt.getTime() <= FOLLOWING_WINDOW_MS).length;
}

export function heartbeatDue(lastSeenAt: Date | null, now = new Date()): boolean {
  return !lastSeenAt || now.getTime() - lastSeenAt.getTime() >= HEARTBEAT_EVERY_MS;
}

// How long to wait before asking again. Every second while the screen is in view, every two and a half seconds
// while it is hidden, and never once the session has ended. After failures it backs off, up to fifteen seconds,
// so a phone that has lost signal does not keep trying every second.
export function pollDelay({ visible, ended, failures = 0 }: { visible: boolean; ended: boolean; failures?: number }): number | null {
  if (ended) return null;
  const base = visible ? 1_000 : 2_500;
  if (failures <= 0) return base;
  return Math.min(15_000, base * 2 ** Math.min(failures, 4));
}

export type LiveState = {
  screen: number;
  endedAt: string | null;
  lastDecisionAt: string | null;
  // Only sent to the presenter.
  followers?: number;
  lastDecision?: { by: string; decision: "approved" | "declined"; what: string } | null;
};

// A weak validator for the poll response, so an unchanged state costs a 304 and no body.
export function liveEtag(state: LiveState): string {
  return `W/"${[state.screen, state.endedAt ?? "-", state.lastDecisionAt ?? "-", state.followers ?? "-"].join(".")}"`;
}

// The toast the presenter sees when a follower decides.
export function decisionToast(d: { by: string; decision: "approved" | "declined"; what: string }): string {
  return d.decision === "approved" ? `${d.by} approved ${d.what}` : `${d.by} asked for changes to ${d.what}`;
}

export const followersText = (n: number) => (n === 0 ? "No one following yet" : n === 1 ? "1 following" : `${n} following`);
