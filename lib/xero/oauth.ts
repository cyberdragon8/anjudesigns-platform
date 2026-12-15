import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { XERO_AUTHORIZE_URL, xeroApp } from "./config";

// The connect flow sends the studio admin to Xero and Xero sends them back with a code. The "state" value
// ties the return trip to the person who started it, so nobody can be tricked into connecting someone else's Xero.

export const STATE_COOKIE = "xero_connect";

const sign = (value: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(value).digest("base64url");

export function newState(studioId: string, userId: string) {
  const nonce = randomBytes(18).toString("base64url");
  const payload = `${nonce}.${studioId}.${userId}.${Date.now()}`;
  return { state: nonce, cookie: `${payload}.${sign(payload)}` };
}

// Returns who started the flow when the cookie is genuine, less than ten minutes old and matches the state Xero sent back.
export function readState(cookie: string | undefined, state: string | null): { studioId: string; userId: string } | null {
  if (!cookie || !state) return null;
  const parts = cookie.split(".");
  if (parts.length !== 5) return null;
  const [nonce, studioId, userId, at, signature] = parts;
  const expected = Buffer.from(sign(`${nonce}.${studioId}.${userId}.${at}`));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (nonce !== state || Date.now() - Number(at) > 10 * 60 * 1000) return null;
  return { studioId, userId };
}

export function authorizeUrl(redirectUri: string, state: string) {
  const app = xeroApp();
  return `${XERO_AUTHORIZE_URL}?${new URLSearchParams({ response_type: "code", client_id: app.clientId, redirect_uri: redirectUri, scope: app.scopes, state })}`;
}

// The id of the sign in that produced an access token, used to pick the organisation just connected when
// the person has connected more than one before.
export function authEventOf(accessToken: string): string | null {
  try {
    return (JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString("utf8")) as { authentication_event_id?: string }).authentication_event_id ?? null;
  } catch {
    return null;
  }
}
