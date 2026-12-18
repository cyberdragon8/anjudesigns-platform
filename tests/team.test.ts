import { describe, expect, it } from "vitest";
import { countryName, deviceLabel, geoFromHeaders, ipFromHeaders, locationLabel, maskIp, parseUserAgent } from "@/lib/auth/device";
import { actionLabels, allActions, permissionsFor } from "@/lib/auth/permissions";
import { isPastRetention, latest, memberStatus, relativeTime, signInRetentionCutoff } from "@/lib/team/rules";

const ua = {
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  winEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.86",
  winFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iphoneApp: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  ipadSafari: "Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1",
  samsungPhone: "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  androidTablet: "Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  linuxFirefox: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
  headless: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
};

describe("parseUserAgent", () => {
  it.each([
    [ua.macSafari, "Safari", "macOS", "desktop", "Safari on Mac"],
    [ua.macChrome, "Chrome", "macOS", "desktop", "Chrome on Mac"],
    [ua.winEdge, "Edge", "Windows", "desktop", "Edge on Windows"],
    [ua.winFirefox, "Firefox", "Windows", "desktop", "Firefox on Windows"],
    [ua.iphoneSafari, "Safari", "iOS", "phone", "Safari on iPhone"],
    [ua.iphoneChrome, "Chrome", "iOS", "phone", "Chrome on iPhone"],
    [ua.iphoneApp, "Safari", "iOS", "phone", "Safari on iPhone"],
    [ua.ipadSafari, "Safari", "iPadOS", "tablet", "Safari on iPad"],
    [ua.samsungPhone, "Samsung Internet", "Android", "phone", "Samsung Internet on Android phone"],
    [ua.androidTablet, "Chrome", "Android", "tablet", "Chrome on Android tablet"],
    [ua.linuxFirefox, "Firefox", "Linux", "desktop", "Firefox on Linux"],
    [ua.headless, "Chrome", "Linux", "desktop", "Chrome on Linux"],
  ])("reads %s", (agent, browser, os, deviceType, label) => {
    const parsed = parseUserAgent(agent);
    expect(parsed).toEqual({ browser, os, deviceType });
    expect(deviceLabel(parsed.browser, parsed.os, parsed.deviceType)).toBe(label);
  });

  it("copes with nothing to read", () => {
    expect(parseUserAgent(null)).toEqual({ browser: null, os: null, deviceType: "desktop" });
    expect(parseUserAgent("curl/8.4.0")).toEqual({ browser: null, os: null, deviceType: "desktop" });
    expect(deviceLabel(null, null, "desktop")).toBe("Unknown device");
  });
});

describe("maskIp", () => {
  it("hides the last part of an IPv4 address", () => {
    expect(maskIp("203.0.113.42")).toBe("203.0.113.x");
    expect(maskIp("::ffff:198.51.100.7")).toBe("198.51.100.x");
  });
  it("keeps only the network part of an IPv6 address", () => {
    expect(maskIp("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3:x");
    expect(maskIp("2001:db8::1")).toBe("2001:db8:x");
    expect(maskIp("::1")).toBe("::1");
  });
  it("shows nothing when there is no address", () => {
    expect(maskIp(null)).toBeNull();
    expect(maskIp("")).toBeNull();
    expect(maskIp("not an address")).toBe("Hidden");
  });
});

describe("location headers", () => {
  const headers = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });
  it("decodes the city and keeps the country code", () => {
    expect(geoFromHeaders(headers({ "x-vercel-ip-city": "S%C3%A3o%20Paulo", "x-vercel-ip-country-region": "SP", "x-vercel-ip-country": "br" }))).toEqual({ city: "São Paulo", region: "SP", country: "BR" });
    expect(geoFromHeaders(headers({}))).toEqual({ city: null, region: null, country: null });
  });
  it("takes the first forwarded address", () => {
    expect(ipFromHeaders(headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
    expect(ipFromHeaders(headers({}))).toBeNull();
  });
  it("names the place", () => {
    expect(countryName("AU")).toBe("Australia");
    expect(locationLabel("Brisbane", "AU")).toBe("Brisbane, Australia");
    expect(locationLabel(null, "NZ")).toBe("New Zealand");
    expect(locationLabel(null, null)).toBe("Location unknown");
  });
});

describe("member status", () => {
  const now = new Date("2026-12-18T00:00:00Z");
  it("is invited until they first sign in", () => expect(memberStatus(null, now)).toBe("invited"));
  it("is active within 30 days", () => expect(memberStatus(new Date("2026-11-20T00:00:00Z"), now)).toBe("active"));
  it("is inactive after 30 days", () => expect(memberStatus(new Date("2026-11-18T00:00:00Z"), now)).toBe("inactive"));
  it("uses the latest moment it is given", () => {
    expect(latest(null, new Date("2026-01-01"), undefined, new Date("2026-02-01"))?.toISOString()).toBe(new Date("2026-02-01").toISOString());
    expect(latest(null, undefined)).toBeNull();
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms);
  it.each([
    [10_000, "just now"],
    [60_000, "1 minute ago"],
    [5 * 60_000, "5 minutes ago"],
    [60 * 60_000, "1 hour ago"],
    [3 * 60 * 60_000, "3 hours ago"],
    [24 * 60 * 60_000, "1 day ago"],
    [10 * 24 * 60 * 60_000, "10 days ago"],
    [21 * 24 * 60 * 60_000, "3 weeks ago"],
    [120 * 24 * 60 * 60_000, "4 months ago"],
    [400 * 24 * 60 * 60_000, "1 year ago"],
  ])("%i ms reads %s", (ms, text) => expect(relativeTime(ago(ms), now)).toBe(text));
  it("says never when there is no time", () => expect(relativeTime(null, now)).toBe("never"));
  it("treats a time a moment in the future as now", () => expect(relativeTime(new Date(now.getTime() + 5000), now)).toBe("just now"));
});

describe("sign-in retention", () => {
  const now = new Date("2026-12-18T00:00:00Z");
  it("keeps twelve months", () => {
    expect(signInRetentionCutoff(now).toISOString()).toBe("2025-12-18T00:00:00.000Z");
    expect(isPastRetention(new Date("2025-12-17T00:00:00Z"), now)).toBe(true);
    expect(isPastRetention(new Date("2026-06-01T00:00:00Z"), now)).toBe(false);
  });
});

describe("permission names", () => {
  it("names every permission in plain words", () => {
    for (const action of allActions) expect(actionLabels[action].name.length, action).toBeGreaterThan(3);
  });
  it("never gives a client costs or the team", () => {
    expect(permissionsFor("client")).not.toContain("projects.view_costs");
    expect(permissionsFor("client")).not.toContain("studio.manage_team");
    expect(permissionsFor("studio_admin")).toEqual(allActions);
  });
});
