import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets a second checkout run the tests beside another one. The default stays 3100.
const port = Number(process.env.E2E_PORT) || 3100;
export const captureFile = process.env.E2E_MAIL_FILE ?? "/tmp/studioanju-e2e-mail.jsonl";
export const smsCaptureFile = "/tmp/studioanju-e2e-sms.jsonl";
// A signing secret used only by the tests to send the app a correctly signed inbound mail webhook.
// Signs pretend Xero webhooks in the browser tests.
export const xeroWebhookKey = "e2e-xero-webhook-key";
// Signs pretend Stripe webhooks in the card payment test.
export const stripeWebhookSecret = "whsec_e2e_stripe_signing_secret";
// Lets the tests call a scheduled job, such as the monthly summary, the way the scheduler does.
export const cronSecret = "e2e-only-cron-secret";
// Signs pretend website enquiries, and names the throwaway studio that receives them (testStudios.main).
export const enquirySecret = "e2e-only-enquiry-signing-secret-000";
export const enquiryStudioSlug = "e2e-studio";
export const webhookSecret = `whsec_${Buffer.from("e2e-only-webhook-signing-secret!!").toString("base64")}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // The dev server compiles each page on first visit, so allow extra time.
  timeout: 90_000,
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    { name: "ipad", use: { ...devices["iPad Pro 11"], browserName: "chromium" }, testMatch: /(shell|mobile)\.spec\.ts/ },
    { name: "phone", use: { ...devices["iPhone 14"], browserName: "chromium" }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `pnpm exec next dev -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { RATE_LIMITS: "off", XERO_MOCK: "1", STRIPE_MOCK: "1", STRIPE_WEBHOOK_SECRET: stripeWebhookSecret, XERO_WEBHOOK_KEY: xeroWebhookKey, EMAIL_CAPTURE_FILE: captureFile, BETTER_AUTH_URL: `http://localhost:${port}`, RESEND_API_KEY: "", AI_MOCK: "1", SMS_CAPTURE_FILE: smsCaptureFile, RESEND_WEBHOOK_SECRET: webhookSecret, CRON_SECRET: cronSecret, INBOUND_EMAIL_DOMAIN: "mail.studioanju.test", CLIPPER_TEST_PAGES: "1", ENQUIRY_SECRET: enquirySecret, ENQUIRY_STUDIO_SLUG: enquiryStudioSlug },
  },
});
