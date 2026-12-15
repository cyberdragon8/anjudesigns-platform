import { expect, test } from "@playwright/test";
import { people, signIn } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await signIn(page, people.admin.email);
});

test("dashboard shows studio, role and a working help tip", async ({ page }) => {
  await expect(page.getByText("Anju Designs").first()).toBeVisible();
  await expect(page.getByText("Studio Admin").first()).toBeVisible();
  await page.getByRole("button", { name: "More information" }).first().click();
  await expect(page.getByText("Clients never see trade costs or studio margin.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Learn More" })).toHaveAttribute("href", "/help/roles-and-permissions");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Help for This Page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Getting Started With AnjuStudio");
});

test("branding form validates colours and saves", async ({ page }) => {
  await page.goto("/settings/branding");
  await expect(page.getByAltText("Anju Designs logo on a light background")).toBeVisible();
  const primary = page.getByLabel("Primary Colour");
  const save = page.getByRole("button", { name: "Save Branding" });
  await expect(save).toBeDisabled();
  const initial = await primary.inputValue();

  await primary.fill("red");
  await expect(page.locator("p[role=alert]")).toContainText("Use a 6 digit hex colour");
  await expect(save).toBeDisabled();

  // Pick a colour that differs from the saved one so the form has a change to save.
  const next = initial === "#223344" ? "#334455" : "#223344";
  await primary.fill(next);
  await expect(page.locator("p[role=alert]")).toHaveCount(0);
  await save.click();
  await expect(page.getByText("Branding saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Primary Colour")).toHaveValue(next);
});

test("help centre search and article", async ({ page }) => {
  await page.goto("/help");
  await page.getByLabel("Search help articles").fill("logo");
  await expect(page.getByRole("status")).toHaveText("1 article");
  await page.getByRole("link", { name: /Studio Branding/ }).last().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Studio Branding");
  await expect(page.getByRole("heading", { name: "Colours" })).toBeVisible();
  await page.goto("/help");
  await page.getByLabel("Search help articles").fill("zzzz");
  await expect(page.getByText("Nothing matches that search.")).toBeVisible();
});

test("support form blocks bad input and sends a good request", async ({ page }) => {
  await page.goto("/help/support");
  await page.getByRole("button", { name: "Send Request" }).click();
  await expect(page.locator("p[role=alert]")).toHaveCount(3);
  await expect(page.getByText("Choose the topic that fits best")).toBeVisible();

  await page.getByLabel("Topic").selectOption("problem");
  await page.getByLabel("Subject").fill("Test request from automated checks");
  await page.getByLabel("How Can We Help?").fill("short");
  await page.getByLabel("How Can We Help?").blur();
  await expect(page.getByText("Tell us a little more")).toBeVisible();
  await page.getByLabel("How Can We Help?").fill("This is an automated check that the support form saves a request.");
  await page.getByRole("button", { name: "Send Request" }).click();
  await expect(page.getByRole("heading", { name: "Request Sent" })).toBeVisible();
});
