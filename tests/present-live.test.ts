import { describe, expect, it } from "vitest";
import { CODE_LENGTH, countFollowers, decisionToast, displayCode, followersText, FOLLOWING_WINDOW_MS, heartbeatDue, isLive, joinCode, LIVE_MAX_AGE_MS, liveEtag, normaliseCode, pollDelay } from "@/lib/presentations/live";

const now = new Date("2026-12-18T10:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);

describe("join codes", () => {
  it("makes six digits and keeps leading zeros", () => {
    const digits = [0, 4, 2, 9, 1, 7];
    let i = 0;
    expect(joinCode(() => digits[i++])).toBe("042917");
  });

  it("only ever uses digits, whatever the random source gives back", () => {
    for (let n = 0; n < 200; n++) {
      const code = joinCode((max) => Math.floor(Math.random() * max));
      expect(code).toMatch(/^\d{6}$/);
      expect(code).toHaveLength(CODE_LENGTH);
    }
  });

  it("asks the random source for a digit at a time", () => {
    const asked: number[] = [];
    joinCode((max) => {
      asked.push(max);
      return 3;
    });
    expect(asked).toEqual([10, 10, 10, 10, 10, 10]);
  });

  it("accepts a typed code with spaces or a dash and rejects anything else", () => {
    expect(normaliseCode("482913")).toBe("482913");
    expect(normaliseCode(" 482 913 ")).toBe("482913");
    expect(normaliseCode("482-913")).toBe("482913");
    expect(normaliseCode("48291")).toBeNull();
    expect(normaliseCode("4829134")).toBeNull();
    expect(normaliseCode("48291a")).toBeNull();
    expect(normaliseCode("")).toBeNull();
    expect(normaliseCode(482913)).toBeNull();
    expect(normaliseCode("1".repeat(50))).toBeNull();
  });

  it("shows the code in two groups of three", () => {
    expect(displayCode("482913")).toBe("482 913");
  });
});

describe("live sessions", () => {
  it("is live until ended or too old", () => {
    expect(isLive({ startedAt: ago(60_000), endedAt: null }, now)).toBe(true);
    expect(isLive({ startedAt: ago(60_000), endedAt: ago(1_000) }, now)).toBe(false);
    expect(isLive({ startedAt: ago(LIVE_MAX_AGE_MS + 1), endedAt: null }, now)).toBe(false);
  });
});

describe("follower counting", () => {
  it("counts only followers seen within the window", () => {
    const viewers = [{ lastSeenAt: ago(0) }, { lastSeenAt: ago(4_000) }, { lastSeenAt: ago(FOLLOWING_WINDOW_MS) }, { lastSeenAt: ago(FOLLOWING_WINDOW_MS + 1) }, { lastSeenAt: ago(60 * 60_000) }];
    expect(countFollowers(viewers, now)).toBe(3);
    expect(countFollowers([], now)).toBe(0);
  });

  it("writes a heartbeat at most every few seconds", () => {
    expect(heartbeatDue(null, now)).toBe(true);
    expect(heartbeatDue(ago(1_000), now)).toBe(false);
    expect(heartbeatDue(ago(5_000), now)).toBe(true);
  });

  it("says how many are following in words", () => {
    expect(followersText(0)).toBe("No one following yet");
    expect(followersText(1)).toBe("1 following");
    expect(followersText(3)).toBe("3 following");
  });
});

describe("polling", () => {
  it("polls every second in view, less often hidden, and stops once ended", () => {
    expect(pollDelay({ visible: true, ended: false })).toBe(1_000);
    expect(pollDelay({ visible: false, ended: false })).toBe(2_500);
    expect(pollDelay({ visible: true, ended: true })).toBeNull();
    expect(pollDelay({ visible: false, ended: true, failures: 3 })).toBeNull();
  });

  it("backs off after failures, up to fifteen seconds", () => {
    expect(pollDelay({ visible: true, ended: false, failures: 1 })).toBe(2_000);
    expect(pollDelay({ visible: true, ended: false, failures: 2 })).toBe(4_000);
    expect(pollDelay({ visible: true, ended: false, failures: 3 })).toBe(8_000);
    expect(pollDelay({ visible: true, ended: false, failures: 4 })).toBe(15_000);
    expect(pollDelay({ visible: true, ended: false, failures: 40 })).toBe(15_000);
    expect(pollDelay({ visible: false, ended: false, failures: 2 })).toBe(10_000);
  });

  it("changes the validator when anything the screen shows changes", () => {
    const base = { screen: 2, endedAt: null, lastDecisionAt: "2026-12-18T09:00:00.000Z" };
    const tag = liveEtag(base);
    expect(liveEtag({ ...base })).toBe(tag);
    expect(liveEtag({ ...base, screen: 3 })).not.toBe(tag);
    expect(liveEtag({ ...base, endedAt: "2026-12-18T10:00:00.000Z" })).not.toBe(tag);
    expect(liveEtag({ ...base, lastDecisionAt: "2026-12-18T09:30:00.000Z" })).not.toBe(tag);
    expect(liveEtag({ ...base, followers: 2 })).not.toBe(liveEtag({ ...base, followers: 3 }));
    expect(tag.startsWith('W/"')).toBe(true);
  });

  it("describes a decision for the presenter", () => {
    expect(decisionToast({ by: "Sam Example", decision: "approved", what: "Armchair in Living Room" })).toBe("Sam Example approved Armchair in Living Room");
    expect(decisionToast({ by: "Sam Example", decision: "declined", what: "Style and Moodboard" })).toBe("Sam Example asked for changes to Style and Moodboard");
  });
});
