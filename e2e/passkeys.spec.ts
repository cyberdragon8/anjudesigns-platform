import { expect, test, type Page } from "@playwright/test";
import { mailTo, people, signIn } from "./fixtures";

const shown = { visible: true } as const;
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter(shown);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).filter(shown);

test("passkeys: add one, sign in with it, rename it, remove it, and fall back to an email code", async ({ page }) => {
  test.setTimeout(180_000);
  // A pretend fingerprint reader built into the browser, which approves every request.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });

  // With no passkey on the device, the passkey button explains itself and the email code still works.
  await page.goto("/sign-in");
  await button(page, "Use a Passkey").click();
  await expect(text(page, "You were not signed in with a passkey. Try again, or use an email code instead.")).toBeVisible();
  await signIn(page, people.designer.email);

  // My Security is in the account menu under the person's name, or under Account in the phone menu.
  const account = page.getByRole("button", { name: /^Account menu for / }).filter(shown);
  if (await account.count()) await account.first().click();
  else await page.getByRole("button", { name: "Menu" }).filter(shown).click();
  await page.getByRole("link", { name: "My Security" }).filter(shown).click();
  await expect(page.getByRole("heading", { level: 1 }).filter(shown)).toHaveText("My Security");
  await expect(text(page, people.designer.email).first()).toBeVisible();
  await expect(text(page, "You have not added a passkey yet.")).toBeVisible();

  // A name is required, then the passkey is made and the person is told by email.
  const before = mailTo(people.designer.email).length;
  await button(page, "Add a Passkey").click();
  await expect(text(page, "Give the passkey a name, such as the device it is on")).toBeVisible();
  await page.getByLabel("Name for This Passkey").filter(shown).fill("Test Laptop");
  await button(page, "Add a Passkey").click();
  // The security checklist also says "Passkey added", so look at the confirmation message itself.
  await expect(page.getByRole("region", { name: /Notifications/ }).getByText("Passkey added")).toBeVisible();
  const list = page.getByRole("list", { name: "Your passkeys" }).filter(shown);
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("Test Laptop");
  expect((await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials).toHaveLength(1);
  await expect.poll(() => mailTo(people.designer.email).slice(before).map((m) => m.subject), { timeout: 15_000 }).toContain("A Passkey Was Added to Your Studio Anju Account");

  // Rename it.
  await button(page, "Rename Test Laptop").click();
  const rename = page.getByRole("form", { name: "Rename Test Laptop" }).filter(shown);
  await rename.getByLabel("Passkey Name").fill("");
  await rename.getByRole("button", { name: "Save Name" }).click();
  await expect(rename.getByText("Give the passkey a name, such as the device it is on")).toBeVisible();
  // Adding is optional, so the empty add form does not show a complaint of its own.
  await expect(page.getByRole("form", { name: "Add a passkey" }).filter(shown).getByRole("alert")).toHaveCount(0);
  await rename.getByLabel("Passkey Name").fill("Studio iPad");
  await rename.getByRole("button", { name: "Save Name" }).click();
  await expect(text(page, "Passkey renamed")).toBeVisible();
  await expect(list).toContainText("Studio iPad");

  // Sign out, then sign in with the passkey alone: no email address and no code.
  const codesBefore = mailTo(people.designer.email).length;
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await button(page, "Use a Passkey").click();
  await page.waitForURL(/\/dashboard$/);
  await expect(text(page, /^Good (morning|afternoon|evening), Dana$/)).toBeVisible();
  expect(mailTo(people.designer.email)).toHaveLength(codesBefore);

  // Remove it. The device still holds its half, but it no longer opens the account.
  await page.goto("/settings/security");
  await button(page, "Remove Studio iPad").click();
  await expect(text(page, "You will no longer be able to sign in with this passkey. Email codes still work.")).toBeVisible();
  await button(page, "Confirm Remove").click();
  await expect(text(page, "Passkey removed")).toBeVisible();
  await expect(text(page, "You have not added a passkey yet.")).toBeVisible();
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await button(page, "Use a Passkey").click();
  await expect(text(page, "You were not signed in with a passkey. Try again, or use an email code instead.")).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in/);

  // Someone else's passkey cannot be renamed or removed by guessing its id.
  await signIn(page, people.designer.email);
  const forged = await page.request.post("/api/auth/passkey/delete-passkey", { data: { id: "not-a-real-passkey" } });
  expect(forged.ok()).toBe(false);
});
