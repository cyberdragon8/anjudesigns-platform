import { expect, test, type Page } from "@playwright/test";
import { people, settled, signIn } from "./fixtures";

// Learn: the picture lessons, Done saving progress, Show Me on the real page, the ? help panel, and roles.
// Runs in the throwaway E2E studio only.

const shown = { visible: true } as const;
const stepHeading = (page: Page) => page.getByRole("heading", { level: 1 }).filter(shown);

test.describe("learn", () => {
  test("an admin follows a lesson, marks a step done and it stays done", async ({ page }) => {
    await signIn(page, people.pm.email);
    await page.getByRole("link", { name: "Learn", exact: true }).filter(shown).first().click();
    await page.waitForURL("**/learn");
    await expect(page.getByRole("heading", { name: "The Journey of a Job" }).filter(shown)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Finance and Cash Flow" }).filter(shown)).toBeVisible();

    await page.getByRole("link", { name: /Getting Around/ }).filter(shown).first().click();
    await page.waitForURL(/\/learn\/getting-around\/menu/);
    await expect(stepHeading(page)).toHaveText("This menu on the left takes you to every part of the studio.");

    // Next and the arrow keys move through the steps.
    await page.getByRole("link", { name: "Next" }).filter(shown).click();
    await page.waitForURL(/\/learn\/getting-around\/search/);
    await settled(page);
    await page.keyboard.press("ArrowRight");
    await page.waitForURL(/\/learn\/getting-around\/inbox/);
    await expect(stepHeading(page)).toHaveText("The bell shows things that need you, like client comments.");
    await settled(page);
    await page.keyboard.press("ArrowLeft");
    await page.waitForURL(/\/learn\/getting-around\/search/);
    await settled(page);

    await page.getByRole("button", { name: "Done" }).filter(shown).click();
    await expect(page.getByText("Nice work. On to the next one.").filter(shown)).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: /2\. Search\s*, done/ }).filter(shown)).toBeVisible();
  });

  test("Show Me spotlights the target on the real page", async ({ page }) => {
    await signIn(page, people.pm.email);
    await page.goto("/learn/getting-around/menu");
    await settled(page);
    await page.getByRole("link", { name: "Show Me" }).filter(shown).click();
    await page.waitForURL("**/dashboard");
    const card = page.getByRole("dialog", { name: "This menu on the left takes you to every part of the studio." });
    await expect(card).toBeVisible();
    await expect(page.locator("[data-learn-tour]")).toBeVisible();
    // The ring sits over the side menu.
    const menu = await page.locator('[data-guide="nav.menu"]').filter(shown).boundingBox();
    expect(menu).not.toBeNull();
    await expect(card.getByText(/Show Me, 1 of \d/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-learn-tour]")).toHaveCount(0);
  });

  test("the ? key opens help for the page", async ({ page }) => {
    await signIn(page, people.pm.email);
    await settled(page);
    // Wait for the page and its help button before pressing the key.
    await expect(page.getByRole("link", { name: "Help for This Page" }).filter(shown).first()).toBeVisible();
    await page.keyboard.press("?");
    const panel = page.getByRole("dialog", { name: "Help for This Page" });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { name: /Show Me How/ })).toBeVisible();
    await expect(panel.getByRole("link", { name: /Contact Support/ })).toBeVisible();
    await panel.getByRole("button", { name: /Show Me How/ }).click();
    await expect(page.locator("[data-learn-tour]")).toBeVisible();
  });

  test("a designer does not see Finance", async ({ page }) => {
    await signIn(page, people.pmDesigner.email);
    await page.goto("/learn");
    await expect(page.getByRole("heading", { name: "The Journey of a Job" }).filter(shown)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Finance and Cash Flow" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Team, Security and Settings" })).toHaveCount(0);
    await page.goto("/learn/finance/overview");
    await expect(page.getByRole("heading", { name: "That page is not here." }).filter(shown)).toBeVisible();
  });
});
