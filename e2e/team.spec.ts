import { expect, test, type Page } from "@playwright/test";
import { mailTo, people, signIn } from "./fixtures";

const shown = { visible: true } as const;
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter(shown);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).filter(shown);
const trial = { name: "Tessa Trial", email: "e2e-team-detail@studioanju.test" };

async function codeSignIn(page: Page, email: string) {
  const codes = () => mailTo(email).filter((m) => m.subject.includes("Sign In Code"));
  const before = codes().length;
  await page.goto("/sign-in");
  await page.getByLabel("Email Address").filter(shown).fill(email);
  await button(page, "Email Me a Code").click();
  await expect.poll(() => codes().length, { timeout: 15_000 }).toBeGreaterThan(before);
  await page.getByLabel("Sign In Code").filter(shown).fill(codes().at(-1)!.text.match(/\b(\d{6})\b/)![1]);
  await page.waitForURL("**/dashboard");
}

test("team page: figures, permissions table, activity and an invited member", async ({ page }) => {
  await signIn(page, people.pm.email);
  await page.goto("/settings/team");
  for (const label of ["Members", "Studio Admins", "Designers", "Clients", "Active This Week", "Without a Passkey"]) {
    await expect(page.locator("dl > div", { hasText: label }).filter(shown).first()).toBeVisible();
  }
  const members = page.getByRole("list", { name: "Team members" }).filter(shown);
  await expect(members).toContainText("Parker Manager (You)");
  // Just signed in, so the admin shows as active with a recorded sign in.
  const me = members.locator(":scope > li").filter({ hasText: "Parker Manager" });
  await expect(me.getByText("Active", { exact: true })).toBeVisible();
  await expect(me).toContainText(/Chrome on /);

  // The permissions table never gives clients costs or the team.
  const matrix = page.getByRole("table", { name: "Roles and permissions" }).filter(shown);
  const costs = matrix.getByRole("row", { name: /See trade cost and margin/ });
  await expect(costs.getByRole("cell").nth(2)).toHaveText("No");
  await expect(costs.getByRole("cell").nth(0)).toHaveText("Yes");
  await expect(matrix.getByRole("row", { name: /Manage the team/ }).getByRole("cell").nth(1)).toHaveText("No");

  // Someone who has never signed in is Invited and can be sent the email again.
  const invite = page.getByRole("form", { name: "Add a team member" }).filter(shown);
  await invite.getByLabel("Name").fill(trial.name);
  await invite.getByLabel("Email Address").fill(trial.email);
  await button(page, "Send Invite").click();
  await expect(text(page, "Added to the team and emailed")).toBeVisible();
  await expect(invite.getByRole("status")).toHaveText(`Invite sent to ${trial.email}`);
  const row = members.locator(":scope > li").filter({ hasText: trial.name });
  await expect(row.getByText("Invited", { exact: true })).toBeVisible();

  // Selecting the row opens their details under it, kept in the address. Resend Invite is in Access.
  await row.getByText(trial.name, { exact: true }).click();
  await expect(page).toHaveURL(/[?&]open=/);
  const details = page.getByRole("region", { name: `${trial.name} details` }).filter(shown);
  await expect(details.getByRole("region", { name: "Access" })).toBeVisible();
  await expect(details.getByRole("link", { name: "Open Full Page" })).toHaveAttribute("href", /\/settings\/team\/[^/]+$/);
  const before = mailTo(trial.email).length;
  await details.getByRole("button", { name: `Resend Invite to ${trial.name}` }).click();
  await expect(text(page, `Invitation sent to ${trial.email}`)).toBeVisible();
  await expect.poll(() => mailTo(trial.email).length, { timeout: 15_000 }).toBeGreaterThan(before);

  const activity = page.getByRole("list", { name: "Recent team activity" }).filter(shown);
  await expect(activity).toContainText(`Parker Manager added ${trial.name} as Designer`);
  await expect(activity).toContainText(`Parker Manager resent the invitation to ${trial.name}`);
});

test("member page: sign-in history, sign out one device, sign out everywhere, rename and remove", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await signIn(page, people.pm.email);

  // The member from the test above, added again if this test runs on its own, signs in on a second browser.
  await page.goto("/settings/team");
  const invite = page.getByRole("form", { name: "Add a team member" }).filter(shown);
  await invite.getByLabel("Name").fill(trial.name);
  await invite.getByLabel("Email Address").fill(trial.email);
  await button(page, "Add to Team").click();
  await expect(text(page, /Added to the team and emailed|That person is already on your team\./)).toBeVisible();
  const context = await browser.newContext();
  const theirs = await context.newPage();
  await codeSignIn(theirs, trial.email);

  await page.goto("/settings/team");
  await page.getByRole("list", { name: "Team members" }).filter(shown).getByRole("link", { name: `Open ${trial.name}`, exact: true }).click();
  await page.waitForURL(/\/settings\/team\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1, name: trial.name })).toBeVisible();
  await expect(page.getByLabel(`Role for ${trial.name}`).filter(shown)).toHaveValue("designer");
  await expect(page.getByRole("list", { name: `Permissions for ${trial.name}` }).filter(shown)).toContainText("Run projects");
  await expect(page.getByRole("list", { name: `Permissions for ${trial.name}` }).filter(shown)).not.toContainText("Manage the team");

  const history = page.getByRole("table", { name: `Sign-in history for ${trial.name}` }).filter(shown);
  await expect(history).toContainText("Email code");
  await expect(history).toContainText(/Chrome on /);

  // Sign Out This Device ends their session at once.
  const devices = page.getByRole("list", { name: `Devices signed in as ${trial.name}` }).filter(shown);
  await expect(devices.getByRole("listitem")).toHaveCount(1);
  await expect(devices).not.toContainText("This Device");
  await devices.getByRole("button", { name: /^Sign Out This Device/ }).click();
  await expect(text(page, "Signed out of that device")).toBeVisible();
  await expect(text(page, "Not Signed In Anywhere")).toBeVisible();
  await theirs.goto("/projects");
  await expect(theirs).toHaveURL(/\/sign-in$/);

  // Sign Out Everywhere asks once more, then ends every session.
  await codeSignIn(theirs, trial.email);
  await page.reload();
  await button(page, "Sign Out Everywhere").click();
  await button(page, "Confirm Sign Out Everywhere").click();
  await expect(text(page, "Signed out of 1 device")).toBeVisible();
  await theirs.goto("/projects");
  await expect(theirs).toHaveURL(/\/sign-in$/);
  await context.close();

  // The name can be corrected in place.
  await button(page, `Edit the name of ${trial.name}`).click();
  const name = page.getByRole("textbox", { name: "Name", exact: true }).filter(shown);
  await name.fill("Tessa Trialled");
  await name.press("Enter");
  await expect(text(page, "Name saved")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Tessa Trialled" })).toBeVisible();

  // Remove From Studio, from the Danger Zone.
  await button(page, "Remove From Studio").click();
  await button(page, "Confirm Remove").click();
  await page.waitForURL(/\/settings\/team$/);
  await expect(text(page, "Removed from the team and signed out")).toBeVisible();
  await expect(page.getByRole("list", { name: "Team members" }).filter(shown)).not.toContainText("Tessa Trialled");
});

test("member page: your own device cannot be signed out from the list, and you cannot remove yourself", async ({ page }) => {
  await signIn(page, people.pm.email);
  await page.goto("/settings/team");
  await page.getByRole("list", { name: "Team members" }).filter(shown).getByRole("link", { name: "Open Parker Manager", exact: true }).click();
  await page.waitForURL(/\/settings\/team\/[^/]+$/);
  const devices = page.getByRole("list", { name: "Devices signed in as Parker Manager" }).filter(shown);
  const current = devices.getByRole("listitem").filter({ hasText: "This Device" });
  await expect(current).toHaveCount(1);
  await expect(current.getByRole("button")).toHaveCount(0);
  await expect(page.getByLabel("Role for Parker Manager").filter(shown)).toBeDisabled();
  await expect(text(page, "You cannot remove yourself. Ask another studio admin.")).toBeVisible();
  await expect(button(page, "Remove From Studio")).toHaveCount(0);
});

test("security page: your own sign-in history and devices", async ({ page, browser }) => {
  await signIn(page, people.designer.email);
  // A second browser for the same person, to sign out from the first.
  const context = await browser.newContext();
  const other = await context.newPage();
  await signIn(other, people.designer.email);

  await page.goto("/settings/security?tab=history");
  await expect(page.getByRole("table", { name: "Your sign-in history" }).filter(shown)).toContainText("Email code");
  await page.getByRole("navigation", { name: "My security" }).filter(shown).getByRole("link", { name: /^Devices/ }).click();
  await expect(page).toHaveURL(/tab=devices/);
  const devices = page.getByRole("list", { name: "Your signed-in devices" }).filter(shown);
  await expect(devices.getByRole("listitem").filter({ hasText: "This Device" })).toHaveCount(1);
  const before = await devices.getByRole("listitem").count();
  expect(before).toBeGreaterThan(1);
  // Sign out every other device, one by one, until only this one is left. The second browser is among them.
  for (let i = 1; i < before; i++) {
    await devices.getByRole("button", { name: /^Sign Out This Device/ }).first().click();
    await expect(devices.getByRole("listitem")).toHaveCount(before - i);
  }
  await expect(devices.getByRole("listitem")).toHaveCount(1);
  await other.goto("/projects");
  await expect(other).toHaveURL(/\/sign-in$/);
  await context.close();
  // This device is still signed in.
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/projects$/);
});

test("settings: one tab bar for the studio's settings, and none on a person's own pages", async ({ page }) => {
  await signIn(page, people.pm.email);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings\/team$/);
  const bar = page.getByRole("navigation", { name: "Settings", exact: true }).filter(shown);
  for (const name of ["Team", "Project Templates", "Branding", "Proposals", "Email", "Accounting"]) await expect(bar.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(bar.getByRole("link", { name: "Team", exact: true })).toHaveAttribute("aria-current", "page");
  await bar.getByRole("link", { name: "Accounting", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/accounting$/);
  await expect(bar.getByRole("link", { name: "Accounting", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto("/settings/email/log");
  await expect(bar.getByRole("link", { name: "Email", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto("/settings/security");
  await expect(page.getByRole("navigation", { name: "Settings", exact: true })).toHaveCount(0);
});
