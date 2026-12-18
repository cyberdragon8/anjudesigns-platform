import { mkdirSync, writeFileSync } from "node:fs";
import { devices, test, type Page } from "@playwright/test";
import { people, signIn } from "./fixtures";

const kind = process.env.DEVICE ?? "phone";
const preset = kind === "phone" ? devices["iPhone 14"] : devices["iPad Pro 11"];
const viewport = kind === "ipadl" ? { width: 1194, height: 834 } : preset.viewport;
test.use({ ...preset, viewport, browserName: "chromium" });

const out = `/private/tmp/claude-501/s/491193114529/scratchpad/sweep/${kind}${process.env.DARK ? "-dark" : ""}`;
const project = "/projects/a358a19a-c26c-4ef7-b1a9-ca2ae6ea903e";

async function inspect(page: Page) {
  return page.evaluate(() => {
    const findings: string[] = [];
    const width = document.documentElement.clientWidth;
    const describe = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute("aria-label") ? `[${el.getAttribute("aria-label")}]` : ""} "${(el.textContent ?? "").trim().slice(0, 30)}" .${String(el.className).slice(0, 80)}`;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    };
    const insideScroller = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(p).overflowX)) return true;
      return false;
    };
    if (document.documentElement.scrollWidth > width + 1) findings.push(`OVERFLOW page ${document.documentElement.scrollWidth}`);
    const wide = [...document.querySelectorAll("body *")].filter((el) => visible(el) && el.getBoundingClientRect().right > width + 1 && !insideScroller(el));
    for (const el of wide.filter((el) => !wide.some((o) => o !== el && el.contains(o))).slice(0, 5)) findings.push(`WIDE ${describe(el)} right=${Math.round(el.getBoundingClientRect().right)}`);
    for (const el of document.querySelectorAll("button, select, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), summary, a[role=button], [role=tab], nav a")) {
      if (!visible(el) || el.closest("[data-nextjs-dev-tools-button], nextjs-portal, [data-sonner-toaster]")) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 44) findings.push(`SMALL ${Math.round(r.height)}px ${describe(el)}`);
    }
    // Text squeezed into a sliver.
    for (const el of document.querySelectorAll("main h1, main h2, main h3, main p, main td, main th, main dt, main dd, main span, main a")) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      const t = (el.textContent ?? "").trim();
      if (t.length > 12 && r.width < 60 && el.children.length === 0) findings.push(`NARROW ${Math.round(r.width)}px ${describe(el)}`);
    }
    return findings;
  });
}

test("sweep", async ({ page }) => {
  test.setTimeout(900_000);
  page.setDefaultTimeout(20_000);
  mkdirSync(out, { recursive: true });
  const report: Record<string, string[]> = {};
  const shoot = async (name: string, path?: string) => {
    if (path) await page.goto(path);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(700);
    report[name] = await inspect(page);
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
    writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
  };
  const only = process.env.ONLY?.split(",");
  const want = (n: string) => !only || only.includes(n);

  if (want("landing")) await shoot("landing", "/");
  if (want("signin")) await shoot("signin", "/sign-in");
  await signIn(page, people.admin.email);
  if (process.env.DARK) await page.evaluate(() => localStorage.setItem("theme", "dark"));

  const pages: [string, string][] = [
    ["dashboard", "/dashboard"], ["projects", "/projects"], ["project", project], ["schedule", `${project}/schedule`], ["money", `${project}/money`],
    ["presentations", `${project}/presentations`], ["orders", `${project}/orders`], ["renders", `${project}/renders`], ["inspiration", `${project}/inspiration`],
    ["moodboard", `${project}/moodboard`], ["plans", `${project}/plans`], ["catalogue", "/catalogue"], ["suppliers", "/suppliers"], ["clients", "/clients"],
    ["team", "/settings/team"], ["branding", "/settings/branding"], ["accounting", "/settings/accounting"], ["security", "/settings/security"], ["help", "/help"],
    ["helparticle", "/help/connecting-xero"],
  ];
  for (const [n, p] of pages) if (want(n)) await shoot(n, p);

  const follow = async (name: string, from: string, selector: string) => {
    if (!want(name)) return;
    await page.goto(from);
    await page.waitForLoadState("networkidle").catch(() => {});
    const link = page.locator(selector).filter({ visible: true }).first();
    const href = await link.getAttribute("href", { timeout: 8000 }).catch(() => null);
    if (!href) {
      report[name] = ["NOT FOUND"];
      return;
    }
    await shoot(name, href);
    return href;
  };
  const schemes = await follow("schemes", project, 'ul[aria-label="Room schemes"] a, [aria-label="Room schemes"] a');
  if (schemes) await follow("scheme", schemes, 'a[href*="/schemes/"]');
  const pres = await follow("presentation", `${project}/presentations`, 'main a[href*="/presentations/"]');
  if (pres && want("deck")) await shoot("deck", `/present/view/${pres.split("/").pop()}`);
  await follow("product", "/catalogue", 'main a[href^="/catalogue/"]:not([href="/catalogue/new"]):not([href="/catalogue/import"])');
  await follow("supplier", "/suppliers", 'main a[href^="/suppliers/"]:not([href="/suppliers/new"])');
  await follow("plan", `${project}/plans`, 'main a[href*="/plans/"]');

  if (want("menu") && kind !== "ipadl") {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Menu", exact: true }).filter({ visible: true }).click();
    await page.waitForTimeout(500);
    report.menu = await inspect(page);
    await page.screenshot({ path: `${out}/menu.png` });
  }
  writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
});
