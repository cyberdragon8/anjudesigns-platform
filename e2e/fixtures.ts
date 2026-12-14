import { existsSync, readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { captureFile } from "../playwright.config";

export const people = {
  admin: { email: "e2e-admin@anjustudio.test", name: "Edie Admin", role: "studio_admin" },
  designer: { email: "e2e-designer@anjustudio.test", name: "Dana Designer", role: "designer" },
  client: { email: "e2e-client@anjustudio.test", name: "Casey Client", role: "client" },
} as const;

export function mailTo(email: string): { to: string; subject: string; text: string }[] {
  if (!existsSync(captureFile)) return [];
  return readFileSync(captureFile, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((m) => m.to === email);
}

export async function latestCode(email: string, after = 0): Promise<string> {
  await expect.poll(() => mailTo(email).length, { timeout: 15_000 }).toBeGreaterThan(after);
  const code = mailTo(email).at(-1)!.text.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error("No code in captured email");
  return code;
}

export async function signIn(page: Page, email: string) {
  const before = mailTo(email).length;
  await page.goto("/sign-in");
  await page.getByLabel("Email Address").fill(email);
  await page.getByRole("button", { name: "Email Me a Code" }).click();
  await expect(page.getByRole("heading", { name: "Check Your Email" })).toBeVisible();
  await page.getByLabel("Sign In Code").fill(await latestCode(email, before));
  await page.waitForURL("**/dashboard");
}
