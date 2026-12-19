import { expect, test } from "@playwright/test";
import { latestCode, mailTo, people, signIn } from "./fixtures";

test("landing page links to sign in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toContainText("Every room");
  await page.getByRole("link", { name: "Sign In" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page).toHaveTitle("Sign In | Studio Anju");
});

test("signed out visitors are sent to sign in", async ({ page }) => {
  for (const path of ["/dashboard", "/settings/branding", "/help", "/help/support"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test("email is validated in the browser before anything is sent", async ({ page }) => {
  const authCalls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/auth/email-otp")) authCalls.push(r.url());
  });
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Email Me a Code" }).filter({ visible: true }).click();
  await expect(page.locator("p[role=alert]:visible")).toHaveText("Enter an email address like name@example.com");
  await page.getByLabel("Email Address").filter({ visible: true }).fill("not-an-email");
  await page.getByLabel("Email Address").filter({ visible: true }).blur();
  await expect(page.locator("p[role=alert]:visible")).toContainText("Enter an email address like name@example.com");
  await expect(page.getByLabel("Email Address").filter({ visible: true })).toHaveAttribute("aria-invalid", "true");
  expect(authCalls).toEqual([]);
});

test("an unknown email gets the same screen and no code", async ({ page }) => {
  const stranger = "nobody@studioanju.test";
  await page.goto("/sign-in");
  await page.getByLabel("Email Address").filter({ visible: true }).fill(stranger);
  await page.getByRole("button", { name: "Email Me a Code" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "Check Your Email" }).filter({ visible: true })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(mailTo(stranger)).toEqual([]);
});

test("a wrong code is rejected, the right code signs in once, and sign out works", async ({ page }) => {
  const { email } = people.admin;
  await page.goto("/sign-in");
  await page.getByLabel("Email Address").filter({ visible: true }).fill(email);
  const sent = mailTo(email).length;
  await page.getByRole("button", { name: "Email Me a Code" }).filter({ visible: true }).click();
  const code = await latestCode(email, sent);
  const wrong = code === "000000" ? "111111" : "000000";

  await page.getByLabel("Sign In Code").filter({ visible: true }).fill(wrong);
  await expect(page.locator("p[role=alert]:visible")).toContainText("not right or has expired");

  await page.getByLabel("Sign In Code").filter({ visible: true }).fill(code);
  await page.waitForURL("**/dashboard");
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(/^Good (morning|afternoon|evening), Edie$/);

  // Sign Out sits in the account menu on wide screens and in the Menu on phones.
  const account = page.getByRole("button", { name: /^Account menu for / }).filter({ visible: true });
  if (await account.count()) await account.first().click();
  else await page.getByRole("button", { name: "Menu" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Sign Out" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in$/);

  // The used code cannot be replayed.
  await page.getByLabel("Email Address").filter({ visible: true }).fill(email);
  await page.getByRole("button", { name: "Email Me a Code" }).filter({ visible: true }).click();
  await latestCode(email, sent + 1);
  await page.getByLabel("Sign In Code").filter({ visible: true }).fill(code);
  await expect(page.locator("p[role=alert]:visible")).toContainText("not right or has expired");
});

test("roles control what each person can reach", async ({ browser }) => {
  for (const [who, sees] of [
    ["admin", true],
    ["designer", false],
    ["client", false],
  ] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, people[who].email);
    // Studio setup sits behind Settings. Designers may open only Email there, so Branding is for admins alone.
    await expect(page.getByRole("link", { name: "Settings", exact: true }).filter({ visible: true })).toHaveCount(who === "client" ? 0 : 1);
    await page.goto("/settings");
    if (who === "client") await expect(page).toHaveURL(/\/dashboard$/);
    else await expect(page.getByRole("list", { name: "Studio settings" }).filter({ visible: true }).getByRole("link", { name: /^Branding/ })).toHaveCount(sees ? 1 : 0);
    await page.goto("/settings/branding");
    await expect(page).toHaveURL(sees ? /\/settings\/branding$/ : /\/dashboard$/);
    if (who === "client") {
      await page.goto("/help/roles-and-permissions");
      await expect(page.getByText("That page is not here.").filter({ visible: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Roles and Permissions" }).filter({ visible: true })).toHaveCount(0);
    }
    await context.close();
  }
});
