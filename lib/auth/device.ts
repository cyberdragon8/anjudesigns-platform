// Pure helpers that describe where and how someone signed in. No database or request access here, so they are unit tested.

export type DeviceType = "desktop" | "tablet" | "phone";
export type ParsedAgent = { browser: string | null; os: string | null; deviceType: DeviceType };

const has = (ua: string, needle: string) => ua.includes(needle);

/** Reads a browser user agent string into a browser name, an operating system and a device type. */
export function parseUserAgent(ua: string | null | undefined): ParsedAgent {
  const s = (ua ?? "").trim();
  if (!s) return { browser: null, os: null, deviceType: "desktop" };

  // Order matters: Edge, Samsung and Opera also say Chrome and Safari, and Chrome also says Safari.
  let browser: string | null = null;
  if (/\bEdg(e|A|iOS)?\//.test(s)) browser = "Edge";
  else if (has(s, "SamsungBrowser/")) browser = "Samsung Internet";
  else if (/\bOPR\/|\bOPiOS\//.test(s)) browser = "Opera";
  else if (/\bFirefox\/|\bFxiOS\//.test(s)) browser = "Firefox";
  else if (/Chrome\/|\bCriOS\//.test(s)) browser = "Chrome";
  else if (has(s, "Safari/") && has(s, "Version/")) browser = "Safari";
  else if (/iPhone|iPad|iPod/.test(s) && has(s, "AppleWebKit/")) browser = "Safari";

  let os: string | null = null;
  if (has(s, "iPad")) os = "iPadOS";
  else if (/iPhone|iPod/.test(s)) os = "iOS";
  else if (has(s, "Android")) os = "Android";
  else if (has(s, "Windows")) os = "Windows";
  else if (has(s, "CrOS")) os = "ChromeOS";
  else if (/Mac OS X|Macintosh/.test(s)) os = "macOS";
  else if (has(s, "Linux")) os = "Linux";

  let deviceType: DeviceType = "desktop";
  if (os === "iPadOS" || has(s, "Tablet") || (os === "Android" && !has(s, "Mobile"))) deviceType = "tablet";
  else if (os === "iOS" || os === "Android" || has(s, "Mobile")) deviceType = "phone";

  return { browser, os, deviceType };
}

/** The kind of device in plain words, such as "iPhone", "Mac" or "Android phone". */
export function deviceName(os: string | null | undefined, deviceType: DeviceType | string | null | undefined): string {
  switch (os) {
    case "iOS":
      return "iPhone";
    case "iPadOS":
      return "iPad";
    case "macOS":
      return "Mac";
    case "Windows":
      return deviceType === "tablet" ? "Windows tablet" : "Windows";
    case "Android":
      return deviceType === "tablet" ? "Android tablet" : "Android phone";
    case "ChromeOS":
      return "Chromebook";
    case "Linux":
      return "Linux";
    default:
      return deviceType === "phone" ? "a phone" : deviceType === "tablet" ? "a tablet" : "a computer";
  }
}

/** For example "Safari on iPhone". */
export function deviceLabel(browser: string | null | undefined, os: string | null | undefined, deviceType: DeviceType | string | null | undefined): string {
  const where = deviceName(os, deviceType);
  if (!browser && !os) return "Unknown device";
  return `${browser ?? "A browser"} on ${where}`;
}

/** The person's approximate place, from the location headers Vercel adds to each request. */
export type Geo = { city: string | null; region: string | null; country: string | null };

function decode(value: string | null) {
  if (!value) return null;
  try {
    return decodeURIComponent(value).trim() || null;
  } catch {
    return value.trim() || null;
  }
}

export function geoFromHeaders(headers: { get(name: string): string | null } | null | undefined): Geo {
  if (!headers) return { city: null, region: null, country: null };
  return {
    city: decode(headers.get("x-vercel-ip-city")),
    region: decode(headers.get("x-vercel-ip-country-region")),
    country: decode(headers.get("x-vercel-ip-country"))?.toUpperCase() ?? null,
  };
}

/** The first address in x-forwarded-for, which is the visitor's own. */
export function ipFromHeaders(headers: { get(name: string): string | null } | null | undefined): string | null {
  const forwarded = headers?.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || headers?.get("x-real-ip")?.trim() || null;
}

let countries: Intl.DisplayNames | null = null;
/** "AU" becomes "Australia". Unknown codes are shown as they are. */
export function countryName(code: string | null | undefined): string | null {
  if (!code) return null;
  try {
    countries ??= new Intl.DisplayNames(["en-AU"], { type: "region" });
    return countries.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** For example "Brisbane, Australia", or "Location unknown" when the network gave no place. */
export function locationLabel(city: string | null | undefined, country: string | null | undefined): string {
  const parts = [city, countryName(country)].filter(Boolean);
  return parts.length ? parts.join(", ") : "Location unknown";
}

/**
 * Hides the last part of an address so the page shows roughly where someone was without the full address.
 * 203.0.113.42 becomes 203.0.113.x, and 2001:db8:85a3:8d3::1 becomes 2001:db8:85a3:x.
 */
export function maskIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const value = ip.trim();
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  const v4 = mapped ? mapped[1] : value;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return `${v4.split(".").slice(0, 3).join(".")}.x`;
  if (value.includes(":")) {
    if (value === "::1") return "::1";
    const groups = value.split("::")[0].split(":").filter(Boolean).slice(0, 3);
    return groups.length ? `${groups.join(":")}:x` : "x";
  }
  return "Hidden";
}
