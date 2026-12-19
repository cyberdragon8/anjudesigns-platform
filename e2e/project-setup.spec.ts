import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { enquirySecret } from "../playwright.config";
import { people, signIn } from "./fixtures";

// The Project Setup Wizard, in the throwaway E2E studio. Everyone is made up. Emails end in studioanju.test.

const shown = { visible: true } as const;
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).filter(shown);
const stepHeading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name: new RegExp(`^${name}`) }).filter(shown);
const continueButton = (page: Page) => button(page, /^Continue/);

// A website enquiry, signed the way the website signs it, so it becomes a lead in the E2E studio.
async function postEnquiry(request: APIRequestContext, tag: string) {
  const body = JSON.stringify({
    enquiryId: randomUUID(),
    fullName: `Quinn ${tag} Larkspur`,
    email: `e2e-wizard-${tag}@studioanju.test`,
    mobile: "0400 000 000",
    suburb: "Exampleton",
    projectType: "full_interior_design",
    rooms: ["Living Room", "Dining Room"],
    budgetRange: "50k_to_100k",
    timing: "within_3_months",
    heardFrom: "instagram",
    message: `We would love help with the living areas. Reference ${tag}.`,
    consent: true,
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", enquirySecret).update(`${timestamp}.${body}`).digest("hex");
  const response = await request.post("/api/public/enquiry", { data: body, headers: { "content-type": "application/json", "x-enquiry-timestamp": timestamp, "x-enquiry-signature": signature } });
  expect(response.status()).toBe(201);
}

// From the Client step to the Next Step screen, keeping what the lead filled in.
async function throughToNextStep(page: Page) {
  await expect(stepHeading(page, "Client")).toBeVisible();
  await continueButton(page).click();
  await expect(stepHeading(page, "Project")).toBeVisible();
  await expect(page.getByLabel("Project Name").filter(shown)).toHaveValue("Exampleton Larkspur Residence");
  await expect(page.getByLabel("Client Budget").filter(shown)).toHaveValue("75000");
  await continueButton(page).click();
  await expect(stepHeading(page, "Rooms")).toBeVisible();
  await expect(button(page, /^Living Room/)).toHaveAttribute("aria-pressed", "true");
  await continueButton(page).click();
  await expect(stepHeading(page, "Brief and Inspiration")).toBeVisible();
  await expect(page.getByLabel("Design Brief").filter(shown)).toHaveValue(/help with the living areas/);
  await continueButton(page).click();
  await expect(stepHeading(page, "Team and Client")).toBeVisible();
  await continueButton(page).click();
  await expect(stepHeading(page, "Next Step")).toBeVisible();
  // Each step is saved as the next one opens.
  await expect(page.getByText("Saving your answers").filter(shown)).toHaveCount(0);
}

test("project setup: an admin sets up a website lead from the Inbox through to Create, and the checklist shows", async ({ page, request }) => {
  test.setTimeout(240_000);
  const tag = randomUUID().slice(0, 8);
  // Signed in first, so the code email is not mistaken for the new enquiry email that admins also get.
  await signIn(page, people.pm.email);
  await postEnquiry(request, tag);

  await page.goto("/inbox");
  await page.getByRole("link", { name: `Set Up Project for Quinn ${tag} Larkspur` }).filter(shown).click();
  await page.waitForURL(/\/projects\/new\?lead=/);
  await expect(page.getByLabel("Client Name").filter(shown)).toHaveValue(`Quinn ${tag} Larkspur`);
  await expect(page.getByLabel("Mobile").filter(shown)).toHaveValue("0400 000 000");
  await expect(page.locator('[data-guide="wizard.rail"]:visible')).toBeVisible();

  await throughToNextStep(page);
  await expect(button(page, /^Send a Proposal First/)).toBeVisible();
  await button(page, /^Start the Project Now/).click();
  await continueButton(page).click();

  await expect(stepHeading(page, "Review")).toBeVisible();
  await expect(page.getByRole("region", { name: "Project" }).filter(shown)).toContainText("Exampleton Larkspur Residence");
  await button(page, "Create").click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Exampleton Larkspur Residence" }).filter(shown)).toBeVisible();

  const checklist = page.getByRole("region", { name: /Setup Checklist/ }).filter(shown);
  await expect(checklist).toBeVisible();
  await expect(checklist.getByRole("listitem").filter({ hasText: "Brief Written" })).toContainText("done");
  await expect(checklist.getByRole("link", { name: "Measure the Rooms" })).toBeVisible();

  // The lead is now signed and linked, and is no longer offered for setup.
  await page.goto("/leads");
  await page.getByRole("link", { name: new RegExp(`Quinn ${tag} Larkspur`) }).filter(shown).first().click();
  await expect(page.getByText("Signed and set up.").filter(shown)).toBeVisible();
  await expect(page.getByRole("link", { name: "Set Up Project" }).filter(shown)).toHaveCount(0);
});

test("project setup: a designer only sees Send a Proposal First, and a saved setup is resumed", async ({ page, request }) => {
  test.setTimeout(240_000);
  const tag = randomUUID().slice(0, 8);
  await postEnquiry(request, tag);
  await signIn(page, people.pmDesigner.email);

  await page.goto("/projects/new");
  await expect(stepHeading(page, "Start From")).toBeVisible();
  await button(page, /^A Lead/).click();
  await page.getByRole("searchbox", { name: "Search leads" }).filter(shown).fill(tag);
  await button(page, new RegExp(`^Quinn ${tag} Larkspur`)).click();
  await expect(page.getByRole("complementary", { name: "Enquiry answers" }).filter(shown)).toContainText("Exampleton");
  await continueButton(page).click();

  await throughToNextStep(page);
  await expect(button(page, /^Send a Proposal First/)).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, /^Start the Project Now/)).toHaveCount(0);

  // Leave and come back: the setup waits under Continue a Setup, at the step it was left on.
  await page.waitForURL(/\/projects\/new\?setup=/);
  await page.goto("/projects/new");
  const drafts = page.getByRole("region", { name: "Continue a Setup" }).filter(shown);
  await expect(drafts).toContainText("Exampleton Larkspur Residence");
  await drafts.getByRole("link", { name: /^Continue Exampleton Larkspur Residence/ }).first().click();
  await expect(stepHeading(page, "Next Step")).toBeVisible();
  await expect(button(page, /^Start the Project Now/)).toHaveCount(0);
  await continueButton(page).click();
  await expect(stepHeading(page, "Review")).toBeVisible();
});
