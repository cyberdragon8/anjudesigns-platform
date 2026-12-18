// Turns stored sign-in records and sessions into the plain words the Team and Security pages show.
import { deviceLabel, locationLabel, maskIp, parseUserAgent, type DeviceType } from "@/lib/auth/device";
import { formatDateTime } from "@/lib/format";
import { relativeTime } from "./rules";

export const methodLabels: Record<string, string> = { email_code: "Email code", passkey: "Passkey", other: "Other" };

export type SignInRow = { id: string; when: string; ago: string; method: string; success: boolean; device: string; deviceType: DeviceType; location: string; ip: string | null };

export function signInRow(
  e: { id: string; at: Date; method: string; success: boolean; ipAddress: string | null; city: string | null; country: string | null; browser: string | null; os: string | null; deviceType: string | null },
  now: Date,
): SignInRow {
  return {
    id: e.id,
    when: formatDateTime(e.at),
    ago: relativeTime(e.at, now),
    method: methodLabels[e.method] ?? "Other",
    success: e.success,
    device: deviceLabel(e.browser, e.os, e.deviceType),
    deviceType: asDeviceType(e.deviceType),
    location: locationLabel(e.city, e.country),
    ip: maskIp(e.ipAddress),
  };
}

export type SessionRow = { id: string; device: string; deviceType: DeviceType; location: string; ip: string | null; signedIn: string; lastActive: string; method: string | null; isCurrent: boolean };

export function sessionRow(
  s: {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    ipAddress: string | null;
    userAgent: string | null;
    event: { method: string; city: string | null; country: string | null; browser: string | null; os: string | null; deviceType: string | null } | null;
  },
  currentSessionId: string | null,
  now: Date,
): SessionRow {
  // Sessions from before sign-in records began have no record, so the device is read from the session itself.
  const agent = s.event ?? parseUserAgent(s.userAgent);
  return {
    id: s.id,
    device: deviceLabel(agent.browser, agent.os, agent.deviceType),
    deviceType: asDeviceType(agent.deviceType),
    location: s.event ? locationLabel(s.event.city, s.event.country) : "Location not recorded",
    ip: maskIp(s.ipAddress),
    signedIn: formatDateTime(s.createdAt),
    lastActive: relativeTime(s.updatedAt, now),
    method: s.event ? (methodLabels[s.event.method] ?? null) : null,
    isCurrent: s.id === currentSessionId,
  };
}

export function asDeviceType(value: string | null | undefined): DeviceType {
  return value === "phone" || value === "tablet" ? value : "desktop";
}

/** Capitalises the first letter, for relative times at the start of a line. */
export const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
