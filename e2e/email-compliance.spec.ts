import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { config } from "dotenv";
import { and, eq } from "drizzle-orm";
import { db } from "../lib/db";
import { auditLog, users } from "../lib/db/schema";
import { captureFile, cronSecret, webhookSecret } from "../playwright.config";
import { people, settled, signIn } from "./fixtures";

config({ path: ".env.local" });

// Spam Act good practice, end to end: who sent it, why, how to stop it, that stopping works, and the Email Log.
// The monthly summary is the optional email used, because a scheduled job sends it and the test can run that job.
// It goes to the admin of the throwaway studio, which is made fresh for every run.

type Captured = { id: string; to: string; subject: string; text: string; kind: string; headers: Record<string, string> };

const shown = { visible: true } as const;
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter(shown);
const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { name }).filter(shown);
const admin = people.pm;

function captured(email: string): Captured[] {
  if (!existsSync(captureFile)) return [];
  return readFileSync(captureFile, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((m) => m.to === email);
}
const monthly = () => captured(admin.email).filter((m) => m.kind === "monthly_summary");

function signed(body: string, id: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", Buffer.from(webhookSecret.slice(6), "base64")).update(`${id}.${timestamp}.${body}`).digest("base64");
  return { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${signature}`, "content-type": "application/json" };
}

async function runMonthlySummary(page: Page) {
  const response = await page.request.get("/api/cron/monthly-summary", { headers: { authorization: `Bearer ${cronSecret}` }, timeout: 80_000 });
  expect(response.status()).toBe(200);
  return response.json() as Promise<{ sent: number; skipped: number; failed: number }>;
}

/** Lets the job consider this person again, as it will next month. */
async function forgetMonthlySent() {
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, admin.email)).limit(1);
  await db.delete(auditLog).where(and(eq(auditLog.action, "reports.monthly_email_sent"), eq(auditLog.targetId, user.id)));
}

const unsubscribePath = (message: Captured) => {
  const link = message.text.match(/Unsubscribe from these emails: (\S+)/)?.[1];
  if (!link) throw new Error("No unsubscribe link in the email");
  return new URL(link).pathname;
};

test.describe.configure({ mode: "serial" });

test("email compliance: a service email says who sent it and why, and has no unsubscribe", async ({ page }) => {
  await signIn(page, admin.email);
  const code = captured(admin.email).filter((m) => m.kind === "sign_in_code").at(-1)!;
  expect(code.text).toContain("\n--\nSent by ");
  expect(code.text).toContain(`You are receiving this because someone asked to sign in to Studio Anju as ${admin.email}.`);
  expect(code.text.toLowerCase()).not.toContain("unsubscribe");
  expect(code.headers["List-Unsubscribe"]).toBeUndefined();
  expect(code.headers["List-Unsubscribe-Post"]).toBeUndefined();
});

test("email compliance: an optional email carries the footer, the reason, an unsubscribe link and the one click headers", async ({ page }) => {
  await forgetMonthlySent();
  const before = monthly().length;
  const result = await runMonthlySummary(page);
  expect(result.failed).toBe(0);
  await expect.poll(() => monthly().length).toBe(before + 1);
  const email = monthly().at(-1)!;
  expect(email.text).toContain("\n--\nSent by ");
  expect(email.text).toContain("You are receiving this because you are a studio admin and the monthly summary is on for your account.");
  expect(email.text).toMatch(/Unsubscribe from these emails: https?:\/\/\S+\/unsubscribe\/\S+/);
  expect(email.headers["List-Unsubscribe"]).toMatch(/^<https?:\/\/\S+\/api\/unsubscribe\?token=\S+>$/);
  expect(email.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  // Never a dash or a mention of how the wording was produced.
  expect(/[–—]/.test(email.text)).toBe(false);
  expect(/\bAI\b/.test(email.text)).toBe(false);
});

test("email compliance: unsubscribing needs no sign in, stops the next one and shows in the Email Log", async ({ page, browser }) => {
  const email = monthly().at(-1)!;

  // Someone who is not signed in opens the link from their email.
  const visitor = await browser.newContext();
  const open = await visitor.newPage();
  await open.goto(unsubscribePath(email));
  await expect(heading(open, "Stop Monthly Studio Summary Emails?")).toBeVisible();
  await expect(text(open, new RegExp(admin.email))).toBeVisible();
  // Opening the page changed nothing: the job would still send.
  await open.getByRole("button", { name: "Unsubscribe", exact: true }).filter(shown).click();
  await expect(heading(open, "You Are Unsubscribed")).toBeVisible();
  await expect(text(open, /This took effect straight away/)).toBeVisible();
  await visitor.close();

  // The next run holds it back.
  await forgetMonthlySent();
  const before = monthly().length;
  const result = await runMonthlySummary(page);
  expect(result.failed).toBe(0);
  expect(result.skipped).toBeGreaterThan(0);
  expect(monthly().length).toBe(before);

  // The studio admin sees both in the Email Log: the one that went and the one that was held back.
  await signIn(page, admin.email);
  await page.goto("/settings/email/log?kind=monthly_summary");
  await settled(page);
  await expect(heading(page, "Email Log")).toBeVisible();
  const rows = page.getByRole("table").filter(shown).getByRole("row").filter({ hasText: admin.email });
  await expect(rows.filter({ hasText: "Not Sent, Unsubscribed" })).toHaveCount(1);
  await expect(rows.filter({ hasText: /Sent$/ })).toHaveCount(1);

  // Their own Notifications page shows the switch off.
  await page.goto("/settings/notifications");
  await expect(page.getByRole("switch", { name: "Send me Monthly Studio Summary" }).filter(shown)).toHaveAttribute("aria-checked", "false");
});

test("email compliance: the Email Log shows a sent email as delivered after a signed delivery update", async ({ page }) => {
  const email = monthly().at(-1)!;
  const body = JSON.stringify({ type: "email.delivered", data: { email_id: email.id, to: [admin.email] } });

  // An update that is not signed is refused.
  expect((await page.request.post("/api/webhooks/resend-inbound", { data: body, headers: { "content-type": "application/json" } })).status()).toBe(401);
  const ok = await page.request.post("/api/webhooks/resend-inbound", { data: body, headers: signed(body, `compliance-${Date.now()}`) });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual({ stored: true });

  await signIn(page, admin.email);
  await page.goto("/settings/email/log?kind=monthly_summary&status=delivered");
  await settled(page);
  const row = page.getByRole("table").filter(shown).getByRole("row").filter({ hasText: admin.email });
  await expect(row).toHaveCount(1);
  await expect(row.getByText("Delivered")).toBeVisible();

  // The details show each step, and the message as sent without its unsubscribe link.
  await row.getByRole("link", { name: /^Details for / }).click();
  const details = page.getByRole("dialog", { name: "Message details" }).filter(shown);
  const timeline = details.getByRole("list", { name: "Status timeline" });
  for (const step of ["Queued", "Sent", "Delivered"]) await expect(timeline.getByText(step, { exact: true })).toBeVisible();
  await expect(details.getByText("Monthly Studio Summary").first()).toBeVisible();

  // A sign in code is logged as an event, without the code.
  await page.goto("/settings/email/log?kind=sign_in_code");
  await settled(page);
  const codeRow = page.getByRole("table").filter(shown).getByRole("row").filter({ hasText: admin.email }).first();
  await expect(codeRow.getByText("Your Studio Anju Sign In Code", { exact: true })).toBeVisible();
  await codeRow.getByRole("link", { name: /^Details for / }).click();
  await expect(page.getByRole("dialog", { name: "Message details" }).filter(shown).getByText("Sign In Code sent. The code is not kept.")).toBeVisible();

  // The download has the same rows.
  const csv = await page.request.get("/api/email-log/export?kind=monthly_summary");
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain('"Not Sent, Unsubscribed"');
});

test("email compliance: a mail program's one click unsubscribe works, and the link can turn emails back on", async ({ page, browser }) => {
  const path = unsubscribePath(monthly().at(-1)!);
  const token = decodeURIComponent(path.split("/").pop()!);
  const visitor = await browser.newContext();
  const open = await visitor.newPage();

  // Turn it back on from the page, as someone who pressed by mistake would.
  await open.goto(path);
  await expect(heading(open, "Already Unsubscribed")).toBeVisible();
  await open.getByRole("button", { name: "Turn These Back On" }).filter(shown).click();
  await expect(heading(open, "Turned Back On")).toBeVisible();

  // A plain GET, as a mail scanner makes, changes nothing.
  await page.request.get(`/api/unsubscribe?token=${encodeURIComponent(token)}`);
  await open.goto(path);
  await expect(heading(open, "Stop Monthly Studio Summary Emails?")).toBeVisible();

  // The one click POST from a mail program unsubscribes straight away.
  const oneClick = await page.request.post(`/api/unsubscribe?token=${encodeURIComponent(token)}`, { form: { "List-Unsubscribe": "One-Click" } });
  expect(oneClick.status()).toBe(200);
  await open.goto(path);
  await expect(heading(open, "Already Unsubscribed")).toBeVisible();

  // A made up link is refused, by the page and by the address mail programs post to.
  await open.goto("/unsubscribe/not-a-real-token");
  await expect(heading(open, "This Link Does Not Work")).toBeVisible();
  expect((await page.request.post("/api/unsubscribe?token=not-a-real-token", { form: { "List-Unsubscribe": "One-Click" } })).status()).toBe(400);
  await visitor.close();
});

test("email compliance: only people who can manage the studio open the Email Log", async ({ page }) => {
  await signIn(page, people.pmDesigner.email);
  await page.goto("/settings/email/log");
  await expect(page).toHaveURL(/\/dashboard$/);
  expect((await page.request.get("/api/email-log/export")).status()).toBe(404);
});
