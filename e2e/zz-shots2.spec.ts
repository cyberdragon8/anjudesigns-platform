import { test } from "@playwright/test";
import { people, signIn } from "./fixtures";

const out = "/private/tmp/claude-501/s/491193114529/scratchpad/shots2";
const project = "/projects/a358a19a-c26c-4ef7-b1a9-ca2ae6ea903e";
const pages: [string, string][] = [
  ["project", project],
  ["schedule", `${project}/schedule`],
  ["money", `${project}/money`],
  ["presentations", `${project}/presentations`],
  ["orders", `${project}/orders`],
  ["renders", `${project}/renders`],
  ["inspiration", `${project}/inspiration`],
  ["plans", `${project}/plans`],
  ["suppliers", "/suppliers"],
  ["clients", "/clients"],
  ["team", "/settings/team"],
  ["branding", "/settings/branding"],
  ["accounting", "/settings/accounting"],
  ["security", "/settings/security"],
  ["help", "/help"],
];

test("screens", async ({ page }) => {
  test.setTimeout(400_000);
  await signIn(page, people.admin.email);
  for (const [name, path] of pages.filter(([n]) => !process.env.ONLY || process.env.ONLY.split(",").includes(n))) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  }
  if (process.env.ONLY && !process.env.ONLY.includes("supplier,")) return;
  await page.goto("/suppliers");
  await page.locator('main a[href^="/suppliers/"]:not([href="/suppliers/new"])').first().click();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${out}/supplier.png`, fullPage: true });
});
