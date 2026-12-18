import { test } from "@playwright/test";
import { people, signIn } from "./fixtures";

const out = "/private/tmp/claude-501/s/491193114529/scratchpad/shots3";
const project = "/projects/a358a19a-c26c-4ef7-b1a9-ca2ae6ea903e";
const pages: [string, string][] = [
  ["dashboard", "/dashboard"],
  ["project", project],
  ["schedule", `${project}/schedule`],
  ["catalogue", "/catalogue"],
  ["suppliers", "/suppliers"],
];

test("themes", async ({ page, context }) => {
  test.setTimeout(400_000);
  await signIn(page, people.admin.email);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => localStorage.setItem("theme", t), theme);
    for (const [name, path] of pages) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/${theme}-${name}.png` });
    }
  }
  await context.addCookies([{ name: "sa-rail", value: "collapsed", url: "http://localhost:3100" }]);
  await page.goto(project);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/dark-collapsed.png` });
  await context.addCookies([{ name: "sa-rail", value: "open", url: "http://localhost:3100" }, { name: "sa-nav-closed", value: "Studio%2CAccount", url: "http://localhost:3100" }]);
  await page.goto("/dashboard");
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/dark-groups-closed.png` });
});
