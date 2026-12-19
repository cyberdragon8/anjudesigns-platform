import { expect, test } from "@playwright/test";
import { people, signIn } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await signIn(page, people.admin.email);
});

test("dashboard shows studio, role and a working help tip", async ({ page }) => {
  await expect(page.getByRole("img", { name: "Studio Anju" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Studio Admin").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "More information" }).filter({ visible: true }).first().click();
  await expect(page.getByText("Clients never see trade costs or studio margin.").filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Learn More" }).filter({ visible: true })).toHaveAttribute("href", "/help/roles-and-permissions");
  await page.keyboard.press("Escape");
  // Help for This Page opens the help panel, which links to the page's article.
  await page.getByRole("link", { name: "Help for This Page" }).filter({ visible: true }).click();
  await page.getByRole("dialog", { name: "Help for This Page" }).getByRole("link", { name: /Read the Help Article/ }).click();
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText("Getting Started With Studio Anju");
});

test("branding form validates colours and saves", async ({ page }) => {
  await page.goto("/settings/branding");
  await expect(page.getByAltText("Studio Anju logo on a light background").filter({ visible: true })).toBeVisible();
  const primary = page.getByLabel("Primary Colour").filter({ visible: true });
  const save = page.getByRole("button", { name: "Save Branding" }).filter({ visible: true });
  // Nothing to save yet: the bar says so in words, with no Save button.
  await expect(page.getByRole("status").filter({ hasText: "No Changes" }).filter({ visible: true })).toBeVisible();
  await expect(save).toHaveCount(0);
  const initial = await primary.inputValue();

  await primary.fill("red");
  await expect(page.locator("p[role=alert]:visible")).toContainText("Use a 6 digit hex colour");

  // Pick a colour that differs from the saved one so the form has a change to save.
  // Each device uses its own colours, since the desktop and iPad runs save to the same studio at the same time.
  const [a, b] = test.info().project.name === "desktop" ? ["#223344", "#334455"] : ["#445566", "#556677"];
  const next = initial === a ? b : a;
  await primary.fill(next);
  await expect(page.locator("p[role=alert]:visible")).toHaveCount(0);
  await save.click();
  await expect(page.getByText("Branding saved").filter({ visible: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Primary Colour").filter({ visible: true })).toHaveValue(next);
});

test("help centre search and article", async ({ page }) => {
  await page.goto("/help");
  const box = page.getByLabel("Search help articles").filter({ visible: true });
  await box.fill("logo");
  await expect(page.getByRole("status").filter({ visible: true })).toHaveText("1 article");
  // Article titles are suggested as you type. Escape closes the suggestions so the list below can be clicked.
  await expect(page.getByRole("listbox", { name: "Article titles" }).getByRole("option", { name: "Studio Branding" })).toBeVisible();
  await box.press("Escape");
  await expect(page.getByRole("listbox", { name: "Article titles" })).toBeHidden();
  await page.getByRole("link", { name: /Studio Branding/ }).filter({ visible: true }).last().click();
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText("Studio Branding");
  await expect(page.getByRole("heading", { name: "Colours" }).filter({ visible: true })).toBeVisible();
  await page.goto("/help");
  await page.getByLabel("Search help articles").filter({ visible: true }).fill("zzzz");
  await expect(page.getByText("Nothing matches that search.").filter({ visible: true })).toBeVisible();
});

test("support form blocks bad input and sends a good request", async ({ page }) => {
  await page.goto("/help/support");
  await page.getByRole("button", { name: "Send Request" }).filter({ visible: true }).click();
  await expect(page.locator("p[role=alert]:visible")).toHaveCount(3);
  await expect(page.getByText("Choose the topic that fits best").filter({ visible: true })).toBeVisible();

  await page.getByLabel("Topic").filter({ visible: true }).selectOption("problem");
  await page.getByLabel("Subject").filter({ visible: true }).fill("Test request from automated checks");
  await page.getByLabel("How Can We Help?").filter({ visible: true }).fill("short");
  await page.getByLabel("How Can We Help?").filter({ visible: true }).blur();
  await expect(page.getByText("Tell us a little more").filter({ visible: true })).toBeVisible();
  await page.getByLabel("How Can We Help?").filter({ visible: true }).fill("This is an automated check that the support form saves a request.");
  await page.getByRole("button", { name: "Send Request" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "Request Sent" }).filter({ visible: true })).toBeVisible();
});

test("side menu collapses, sections fold, and the theme switches, all remembered", async ({ page }) => {
  // The side menu shows on wide screens only. Phones and upright tablets use the menu button instead.
  test.skip(test.info().project.name !== "desktop", "side menu is for wide screens");
  await page.goto("/dashboard");
  const menu = page.getByRole("complementary");
  await menu.getByRole("button", { name: "Studio" }).click();
  await expect(menu.getByRole("button", { name: "Studio" })).toHaveAttribute("aria-expanded", "false");
  await menu.getByRole("button", { name: "Collapse the side menu" }).click();
  await expect(menu.getByRole("button", { name: "Open the side menu" })).toBeVisible();
  await menu.getByRole("button", { name: /^Account menu for / }).click();
  await page.getByRole("radio", { name: "Dark" }).click();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(menu.getByRole("button", { name: "Open the side menu" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark|light/);
  await menu.getByRole("button", { name: "Open the side menu" }).click();
  await expect(menu.getByRole("button", { name: "Studio" })).toHaveAttribute("aria-expanded", "false");
  await menu.getByRole("button", { name: "Studio" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await menu.getByRole("button", { name: /^Account menu for / }).click();
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});
