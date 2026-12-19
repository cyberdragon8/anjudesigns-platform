import { expect, test, type Page } from "@playwright/test";
import { people, settled, signIn } from "./fixtures";

// Reports and the dashboard figures. The reports only read, so these tests use the throwaway studio's people and
// do not depend on what other tests have created there.

const shown = { visible: true } as const;
const heading = (page: Page) => page.getByRole("heading", { level: 1 }).filter(shown);
const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true }).filter(shown);
const periods = (page: Page) => page.getByRole("form", { name: "Period" }).filter(shown);
const tabs = (page: Page) => page.getByRole("navigation", { name: "Reports" }).filter(shown);

// Each report, with a table it always shows (an empty table still has its heading and Download CSV).
const reports = [
  { slug: "studio-performance", title: "Studio Performance", table: "This Period Against the Last" },
  { slug: "projects", title: "Projects", table: "Every Project" },
  { slug: "suppliers-and-spend", title: "Suppliers and Spend", table: "By Supplier" },
  { slug: "products-and-categories", title: "Products and Categories", table: "Most Chosen Products" },
  { slug: "client-decisions", title: "Client Decisions", table: "By Project" },
  { slug: "team-workload", title: "Team Workload", table: "By Person" },
  { slug: "ai-usage", title: "AI Usage", table: "Month by Month" },
];

test("dashboard: sections across the top, each with its figures, and the address follows the tab", async ({ page }) => {
  await signIn(page, people.pm.email);
  await expect(heading(page)).toHaveText(/^Good (morning|afternoon|evening), Parker$/);
  const tabs = page.getByRole("tablist", { name: "Dashboard sections" }).filter(shown);
  const tab = (name: string) => tabs.getByRole("tab", { name: new RegExp(`^${name}`) });
  for (const name of ["Today", "Projects", "Money", "Studio"]) await expect(tab(name)).toBeVisible();
  await expect(tab("Today")).toHaveAttribute("aria-selected", "true");
  // The headline figures sit above the tabs, on every tab.
  const headline = region(page, "Key figures");
  for (const label of ["Active Projects", "Invoiced This Month", "Gross Margin", "Owed to You", "Waiting on Clients"]) await expect(headline.getByText(label, { exact: true })).toBeVisible();
  await expect(headline.getByRole("link", { name: "Waiting on Clients" })).toHaveAttribute("href", "/reports/client-decisions");
  // Today: the full set of cards.
  for (const name of ["Needs You", "Needs Attention", "Next Four Weeks", "At a glance", "Coming up", "Recent activity"]) await expect(region(page, name)).toBeVisible();

  // The arrow keys move between tabs, and the address keeps the open section.
  await tab("Today").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Projects")).toHaveAttribute("aria-selected", "true");
  await expect(tab("Projects")).toBeFocused();
  await expect(page).toHaveURL(/\/dashboard\?view=projects$/);
  await expect(region(page, "Project figures").getByText("Active Projects", { exact: true })).toBeVisible();
  await expect(region(page, "Projects in Progress").getByRole("link", { name: /All Projects/ })).toHaveAttribute("href", "/projects");
  await expect(region(page, "Projects by stage").getByRole("heading", { name: "Projects by Stage" })).toBeVisible();
  await expect(region(page, "Recent projects")).toBeVisible();
  await expect(region(page, "Key figures")).toBeVisible();

  await tab("Money").click();
  await expect(page).toHaveURL(/\/dashboard\?view=money$/);
  const figures = region(page, "This month's money");
  for (const label of ["Invoiced This Month", "Billed This Month", "Gross Margin", "Owed to You"]) await expect(figures.getByText(label, { exact: true })).toBeVisible();
  await expect(figures.getByRole("link", { name: /Open Finance/ })).toHaveAttribute("href", "/finance");
  for (const name of ["Next Four Weeks", "Owed to you", "Bills to pay"]) await expect(region(page, name)).toBeVisible();

  // A bookmarked section opens straight away.
  await page.goto("/dashboard?view=studio");
  await expect(tab("Studio")).toHaveAttribute("aria-selected", "true");
  for (const label of ["Projects in Progress", "Rooms With a Scheme", "Selections Chosen", "Renders This Month", "Team Activity"]) await expect(region(page, "Studio figures").getByText(label, { exact: true })).toBeVisible();
  await expect(region(page, "At a glance").getByText("Renders This Week", { exact: true })).toBeVisible();
  await expect(region(page, "Recent activity").getByRole("heading", { name: "Recent Activity" })).toBeVisible();
});

test("dashboard: a designer gets the same sections, with Money because designers may open Finance", async ({ page }) => {
  await signIn(page, people.pmDesigner.email);
  const tabs = page.getByRole("tablist", { name: "Dashboard sections" }).filter(shown);
  for (const name of ["Today", "Projects", "Money", "Studio"]) await expect(tabs.getByRole("tab", { name: new RegExp(`^${name}`) })).toBeVisible();
});

test("reports: an admin opens the overview and each report tab, switches the period and downloads a table", async ({ page }) => {
  test.setTimeout(300_000);
  await signIn(page, people.pm.email);

  // The side menu lists Reports under Money. Phones and upright tablets reach it through the Menu button.
  if (test.info().project.name === "desktop") {
    await page.getByRole("navigation", { name: "Main" }).filter(shown).getByRole("link", { name: "Reports", exact: true }).click();
    await page.waitForURL(/\/reports$/);
  } else {
    await page.goto("/reports");
  }
  await expect(heading(page)).toHaveText("Reports");

  // A tab for each report this person may open, and nothing for a report that is not built yet.
  await expect(tabs(page).getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  for (const r of reports) await expect(tabs(page).getByRole("link", { name: r.title, exact: true })).toBeVisible();
  await expect(tabs(page).getByText("Leads and Proposals")).toHaveCount(0);
  await expect(region(page, "Report headlines")).toBeVisible();
  for (const name of ["Projects to Watch", "Waiting on Clients", "Top Suppliers"]) await expect(region(page, name)).toBeVisible();
  await expect(region(page, "Monthly summary email").getByRole("switch", { name: "Monthly Summary Email" })).toBeVisible();

  // The period is kept in the address, and the tabs carry it into each report.
  await periods(page).getByRole("link", { name: "This Month" }).click();
  await expect(page).toHaveURL(/\/reports\?period=month$/);
  await expect(tabs(page).getByRole("link", { name: "Studio Performance", exact: true })).toHaveAttribute("href", "/reports?period=month&tab=studio-performance");

  // Every report opens as a tab with its period and a table with Download CSV. The old addresses still work.
  for (const r of reports) {
    await page.goto(`/reports/${r.slug}?period=quarter`);
    await expect(page).toHaveURL(new RegExp(`/reports\\?period=quarter&tab=${r.slug}$`));
    await expect(heading(page)).toHaveText("Reports");
    await expect(tabs(page).getByRole("link", { name: r.title, exact: true })).toHaveAttribute("aria-current", "page");
    await expect(periods(page).getByRole("link", { name: "This Quarter" })).toHaveAttribute("aria-current", "true");
    if (test.info().project.name === "desktop") await expect(page.getByRole("button", { name: "Print Report" }).filter(shown)).toBeVisible();
    await expect(region(page, r.table).getByRole("link", { name: "Download CSV" })).toHaveAttribute("href", new RegExp(`^/api/reports/${r.slug}\\?period=quarter&table=`));
  }

  // Switching the period: a preset, then a custom range, which compares with the same number of days before it.
  await page.goto("/reports?tab=studio-performance");
  await settled(page);
  await periods(page).getByRole("link", { name: "Last Financial Year" }).click();
  await expect(page).toHaveURL(/period=last-fy/);
  await expect(page).toHaveURL(/tab=studio-performance/);
  await expect(periods(page).getByRole("link", { name: "Last Financial Year" })).toHaveAttribute("aria-current", "true");
  await periods(page).getByRole("button", { name: "Custom" }).click();
  await periods(page).getByLabel("From").fill("2026-01-01");
  await periods(page).getByLabel("To").fill("2026-03-31");
  await expect(page).toHaveURL(/period=custom&from=2026-01-01&to=2026-03-31/);
  await expect(page.getByText(/compared with 3 Oct to 31 Dec 2025/).filter(shown)).toBeVisible();
  const months = region(page, "Month by Month");
  await expect(months.getByRole("columnheader", { name: /Previous Revenue/ })).toBeVisible();
  await expect(months.getByRole("rowheader", { name: "January 2026" })).toBeVisible();

  // The comparison can be hidden, and the choice is kept in the address.
  await page.getByRole("link", { name: "Hide the Comparison" }).filter(shown).click();
  await expect(page).toHaveURL(/compare=off/);
  await expect(months.getByRole("columnheader", { name: /Previous Revenue/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Compare With the Previous Period" }).filter(shown).click();
  await expect(page).not.toHaveURL(/compare=off/);

  // Download CSV gives a spreadsheet with a heading row and one row per month.
  const href = await months.getByRole("link", { name: "Download CSV" }).getAttribute("href");
  expect(href).toBe("/api/reports/studio-performance?period=custom&from=2026-01-01&to=2026-03-31&table=months");
  const response = await page.request.get(href!);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/csv");
  expect(response.headers()["content-disposition"]).toContain('filename="studio-performance-months-2026-01-01-to-2026-03-31.csv"');
  const lines = (await response.text()).split("\r\n");
  expect(lines[0]).toBe("Month,Revenue (AUD),Cost of Sales (AUD),Gross Profit (AUD),Margin (%),Previous Revenue (AUD),Previous Gross Profit (AUD)");
  expect(lines[1]).toMatch(/^January 2026,-?\d+\.\d{2},/);
  expect(lines.filter((l) => l.startsWith("Total,"))).toHaveLength(1);

  // The browser saves it as a file.
  const download = page.waitForEvent("download");
  await months.getByRole("link", { name: "Download CSV" }).click();
  expect((await download).suggestedFilename()).toBe("studio-performance-months-2026-01-01-to-2026-03-31.csv");

  // Projects: filter by stage and sort by a column, both kept in the address and in the CSV link.
  await page.goto("/reports?period=fy&tab=projects");
  await page.getByRole("navigation", { name: "Filter by stage" }).filter(shown).getByRole("link", { name: "Brief" }).click();
  await expect(page).toHaveURL(/stage=brief/);
  const projects = region(page, "Every Project");
  await expect(projects.getByRole("link", { name: "Download CSV" })).toHaveAttribute("href", "/api/reports/projects?period=fy&stage=brief&table=projects");
  await projects.getByRole("columnheader", { name: /Days in Stage/ }).getByRole("link").click();
  await expect(page).toHaveURL(/sort=projects%3AdaysInStage/);
  await expect(projects.getByRole("columnheader", { name: /Days in Stage/ })).toHaveAttribute("aria-sort", /ascending|descending/);
  const projectCsv = await page.request.get("/api/reports/projects?period=fy&table=projects");
  expect(projectCsv.headers()["content-type"]).toContain("text/csv");
  expect((await projectCsv.text()).split("\r\n")[0]).toBe(
    'Project,Stage,"Budget (AUD), Before GST","Selected (AUD), Client prices before GST","Invoiced (AUD), Before GST",Planned Margin (%),Margin So Far (%),Target Margin (%),Days in Stage (Days),Target Date,On Time',
  );
});

test("reports: a designer gets the money reports but not Team Workload, and a client gets none", async ({ page }) => {
  // Designers can see trade cost and margin, so they get the money reports. Team Workload is for studio admins.
  await signIn(page, people.pmDesigner.email);
  await page.goto("/reports");
  await expect(tabs(page).getByRole("link", { name: "Studio Performance", exact: true })).toBeVisible();
  await expect(tabs(page).getByRole("link", { name: "Client Decisions", exact: true })).toBeVisible();
  await expect(tabs(page).getByRole("link", { name: "Team Workload", exact: true })).toHaveCount(0);
  await expect(region(page, "Monthly summary email")).toHaveCount(0);
  await page.goto("/reports/team-workload");
  await expect(page).toHaveURL(/\/reports$/);
  await page.goto("/reports?tab=team-workload");
  await expect(page).toHaveURL(/\/reports$/);
  expect((await page.request.get("/api/reports/team-workload?period=fy&table=team")).status()).toBe(404);
  await page.context().clearCookies();

  // Clients never see trade cost or margin: no menu item, no report pages and no downloads.
  await signIn(page, people.client.email);
  await expect(page.getByRole("link", { name: "Reports", exact: true }).filter(shown)).toHaveCount(0);
  for (const path of ["/reports", "/reports/studio-performance", "/reports/projects", "/reports/client-decisions"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/dashboard$/);
  }
  for (const slug of ["studio-performance", "suppliers-and-spend", "client-decisions"]) expect((await page.request.get(`/api/reports/${slug}?period=fy`)).status()).toBe(404);
});

test("reports: the monthly summary unsubscribe link refuses a made up token", async ({ page }) => {
  const response = await page.request.get("/api/reports/unsubscribe?token=not-a-real-token");
  expect(response.status()).toBe(400);
  expect(await response.text()).toContain("This Link Does Not Work");
});
