import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { expiryFromDays, hashToken, linkState, looksLikeToken, newToken, sameHash } from "@/lib/presentations/tokens";
import { normaliseMobile } from "@/lib/sms";

describe("one time link tokens", () => {
  it("makes long random tokens and stores only a hash", () => {
    const a = newToken();
    const b = newToken();
    expect(a.token).not.toBe(b.token);
    expect(looksLikeToken(a.token)).toBe(true);
    expect(a.hash).toBe(hashToken(a.token));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.token);
  });
  it("rejects anything that is not shaped like a token before touching the database", () => {
    for (const bad of ["", "short", "../../etc/passwd", "a".repeat(44), "a".repeat(42) + "!"]) expect(looksLikeToken(bad), bad).toBe(false);
  });
  it("compares hashes safely", () => {
    const { hash } = newToken();
    expect(sameHash(hash, hash)).toBe(true);
    expect(sameHash(hash, newToken().hash)).toBe(false);
    expect(sameHash(hash, "short")).toBe(false);
  });
  it("knows when a link can be used", () => {
    const now = new Date("2027-01-10T00:00:00Z");
    const future = new Date("2027-01-11T00:00:00Z");
    const past = new Date("2027-01-09T00:00:00Z");
    expect(linkState({ usedAt: null, revokedAt: null, expiresAt: future }, now)).toBe("ok");
    expect(linkState({ usedAt: past, revokedAt: null, expiresAt: future }, now)).toBe("used");
    expect(linkState({ usedAt: null, revokedAt: null, expiresAt: past }, now)).toBe("expired");
    expect(linkState({ usedAt: null, revokedAt: null, expiresAt: now }, now)).toBe("expired");
    expect(linkState({ usedAt: past, revokedAt: past, expiresAt: future }, now)).toBe("revoked");
  });
  it("keeps expiry between 1 and 30 days", () => {
    const from = new Date("2027-01-01T00:00:00Z");
    expect(expiryFromDays(7, from).toISOString()).toBe("2027-01-08T00:00:00.000Z");
    expect(expiryFromDays(0, from).toISOString()).toBe("2027-01-02T00:00:00.000Z");
    expect(expiryFromDays(999, from).toISOString()).toBe("2027-01-31T00:00:00.000Z");
  });
});

describe("mobile numbers", () => {
  it("accepts the ways Australians write a mobile", () => {
    for (const input of ["0412 345 678", "0412345678", "+61 412 345 678", "61412345678", "(0412) 345-678"]) expect(normaliseMobile(input), input).toBe("+61412345678");
  });
  it("rejects landlines, short numbers and blanks", () => {
    for (const input of ["07 3000 0000", "12345", "", null, "+1 415 555 0100"]) expect(normaliseMobile(input), String(input)).toBeNull();
  });
});
