import { test } from "@playwright/test";
import { people, signIn } from "./fixtures";
const out = "/private/tmp/claude-501/s/491193114529/scratchpad/shots5";
const project = "/projects/a358a19a-c26c-4ef7-b1a9-ca2ae6ea903e";
test("stage and dropdowns", async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, people.admin.email);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => localStorage.setItem("theme", t), theme);
    for (const [n, p] of [["project", project], ["catalogue", "/catalogue"], ["team", "/settings/team"], ["schedule", `${project}/schedule`]]) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${out}/${theme}-${n}.png` });
    }
  }
});
