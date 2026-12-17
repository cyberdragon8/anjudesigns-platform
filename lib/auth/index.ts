import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { accounts, passkeys, rateLimits, sessions, users, verifications } from "@/lib/db/schema";
import { sendPasskeyAdded } from "@/lib/email/passkey-added";
import { sendSignInCode } from "@/lib/email/sign-in-code";
import { allowRequest } from "@/lib/security/rate-limit";

function baseUrl() {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "studioanju.com.au";

export const auth = betterAuth({
  baseURL: baseUrl(),
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [
    `https://app.${rootDomain}`,
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ...(process.env.VERCEL_BRANCH_URL ? [`https://${process.env.VERCEL_BRANCH_URL}`] : []),
    ...(process.env.VERCEL_PROJECT_PRODUCTION_URL ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`] : []),
  ],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: users, session: sessions, account: accounts, verification: verifications, rateLimit: rateLimits, passkey: passkeys },
  }),
  user: {
    additionalFields: {
      platformRole: { type: "string", required: false, input: false },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
  // Counted in the database, because each request may reach a different server instance. Per address.
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    storage: "database",
    window: 60,
    max: 30,
    customRules: {
      "/email-otp/send-verification-otp": { window: 300, max: 6 },
      "/sign-in/email-otp": { window: 300, max: 12 },
      "/passkey/verify-authentication": { window: 300, max: 20 },
      "/passkey/generate-register-options": { window: 300, max: 10 },
    },
  },
  plugins: [
    emailOTP({
      // Accounts are created by invitation only.
      disableSignUp: true,
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp, type }) {
        if (type !== "sign-in") return;
        // No more than five codes to one address in fifteen minutes, wherever the requests come from.
        if (!(await allowRequest(`otp:${email.toLowerCase()}`, 5, 15 * 60))) throw new Error("Too many sign in codes requested for this address");
        await sendSignInCode(email, otp);
      },
    }),
    // Passkeys are an extra way in for people who already have an account. One can only be added by someone
    // who is signed in, so accounts stay by invitation only, and the email code always remains as a way in.
    passkey({
      // A passkey is tied to the site address it was made on. Set PASSKEY_RP_ID if the address people use
      // is not the one in BETTER_AUTH_URL.
      rpID: process.env.PASSKEY_RP_ID || new URL(baseUrl()).hostname,
      rpName: "Studio Anju",
      registration: {
        // The person is told by email whenever a passkey is added, so one added by someone else is noticed.
        async afterVerification({ user }) {
          try {
            const [owner] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, user.id)).limit(1);
            if (owner) await sendPasskeyAdded(owner.email, owner.name);
          } catch (error) {
            console.error("Passkey notice failed", error);
          }
        },
      },
    }),
    nextCookies(),
  ],
});
