import { test } from "@playwright/test";
import { people, signIn } from "./fixtures";
const out = "/private/tmp/claude-501/s/491193114529/scratchpad/shots4";
test("round 3", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/sign-in");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/sign-in.png` });
  await signIn(page, people.admin.email);
  for (const [n, p] of [["help", "/help"], ["help-start", "/help/getting-started"], ["help-schemes", "/help/room-schemes"], ["dashboard", "/dashboard"]]) {
    await page.goto(p);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${n}.png`, fullPage: n.startsWith("help") });
  }
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto("/help/getting-started");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/help-start-dark.png` });
});
