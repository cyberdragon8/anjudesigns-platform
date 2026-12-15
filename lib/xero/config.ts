// Settings for the studio's Xero app. Created at developer.xero.com and added to Vercel as environment variables.

export const XERO_AUTHORIZE_URL = "https://login.xero.com/identity/connect/authorize";
export const XERO_TOKEN_URL = "https://identity.xero.com/connect/token";
export const XERO_CONNECTIONS_URL = "https://api.xero.com/connections";
export const XERO_API_URL = "https://api.xero.com/api.xro/2.0";

// What the app asks Xero for permission to do. offline_access lets it keep working without asking again.
// Xero has been moving apps to narrower permission names, so the list can be replaced with XERO_SCOPES.
const DEFAULT_SCOPES = "openid profile email offline_access accounting.transactions accounting.contacts accounting.settings";

// A pretend Xero for local work and browser tests. Never used in production.
export const xeroMocked = () => process.env.XERO_MOCK === "1" && process.env.NODE_ENV !== "production";

export const xeroConfigured = () => xeroMocked() || Boolean(process.env.XERO_CLIENT_ID && process.env.XERO_CLIENT_SECRET);

export function xeroApp() {
  const clientId = process.env.XERO_CLIENT_ID ?? (xeroMocked() ? "mock-client" : "");
  const clientSecret = process.env.XERO_CLIENT_SECRET ?? (xeroMocked() ? "mock-secret" : "");
  if (!clientId || !clientSecret) throw new Error("Xero is not set up");
  return { clientId, clientSecret, scopes: process.env.XERO_SCOPES?.trim() || DEFAULT_SCOPES };
}
