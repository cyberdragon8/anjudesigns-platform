import { test } from "@playwright/test";
import { people, signIn } from "./fixtures";

const out = "/private/tmp/claude-501/s/491193114529/scratchpad/shots";
const project = "/projects/a358a19a-c26c-4ef7-b1a9-ca2ae6ea903e";
const pages: [string, string][] = [
  ["dashboard", "/dashboard"],
  ["project", project],
  ["schemes", `${project}/rooms/4211e95e-0eaf-4cd4-b5c4-5b1cb508699a/schemes`],
  ["catalogue", "/catalogue"],
  ["projects", "/projects"],
];

test("sign in screenshot", async ({ page }) => {
  await page.goto("/sign-in");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/sign-in-${test.info().project.name}.png` });
});

test("screenshots", async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page, people.admin.email);
  for (const [name, path] of pages) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/${name}-${test.info().project.name}.png`, fullPage: process.env.FULL === "1" });
  }
  await page.goto(pages[2][1]);
  await page.getByRole("link", { name: "Open and Fine Tune" }).first().click();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/scheme-${test.info().project.name}.png` });
  await page.screenshot({ path: `${out}/scheme-full-${test.info().project.name}.png`, fullPage: true });
});
