import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { db } from "@/lib/db";
import { accounts, rateLimits, sessions, users, verifications } from "@/lib/db/schema";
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

const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "anjustudio.com.au";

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
    schema: { user: users, session: sessions, account: accounts, verification: verifications, rateLimit: rateLimits },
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
    nextCookies(),
  ],
});
