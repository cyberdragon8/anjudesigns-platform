import { existsSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { smsCaptureFile } from "../playwright.config";
import { mailTo, people, signIn } from "./fixtures";

const shown = { visible: true } as const;
const form = (page: Page, name: string) => page.getByRole("form", { name }).filter(shown);
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter(shown);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).filter(shown);
const client = { name: "Priya Client", email: "e2e-invited-client@studioanju.test" };

async function clientSignIn(page: Page) {
  const before = mailTo(client.email).length;
  await page.goto("/sign-in");
  await page.getByLabel("Email Address").filter(shown).fill(client.email);
  await button(page, "Email Me a Code").click();
  const mails = async () => mailTo(client.email).filter((m) => m.subject.includes("Sign In Code")).length;
  const had = mailTo(client.email).slice(0, before).filter((m) => m.subject.includes("Sign In Code")).length;
  await expect.poll(mails, { timeout: 15_000 }).toBeGreaterThan(had);
  const code = mailTo(client.email).filter((m) => m.subject.includes("Sign In Code")).at(-1)!.text.match(/\b(\d{6})\b/)![1];
  await page.getByLabel("Sign In Code").filter(shown).fill(code);
  await page.waitForURL("**/dashboard");
}

test("presentations: build, invite, publish, client comments and approves, one time links, and what clients can never see", async ({ page, browser }) => {
  test.setTimeout(420_000);
  await signIn(page, people.pm.email);

  // A supplier at 40% off with one product, on a project with one room and one selected item.
  await page.goto("/suppliers/new");
  await form(page, "Supplier details").getByLabel("Supplier Name").fill("Hidden Trade Supplier");
  await form(page, "Supplier details").getByLabel("Trade Discount Off Retail (%)").fill("40");
  await button(page, "Add Supplier").click();
  await page.waitForURL(/\/suppliers\/[0-9a-f-]{36}$/);
  await page.goto(`/catalogue/new?supplier=${page.url().split("/").pop()}`);
  await form(page, "Product details").getByLabel("Product Name").fill("Presentation Armchair");
  await form(page, "Product details").getByLabel("Retail Price (AUD)").fill("3300");
  await button(page, "Add Product").click();
  await page.waitForURL(/\/catalogue\/[0-9a-f-]{36}$/);

  await page.goto("/projects/new");
  const create = page.locator("form", { has: page.getByRole("button", { name: "Create Project" }) }).filter(shown);
  await create.getByLabel("Project Name").fill("Presentation Check");
  await create.getByRole("button", { name: "Create Project" }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  const projectUrl = page.url();
  await button(page, "Add a Room").click();
  await form(page, "Add room").getByLabel("Room Name").fill("Living Room");
  await form(page, "Add room").getByRole("button", { name: "Add Room" }).click();
  await expect(button(page, "Edit Living Room")).toBeVisible();

  await page.goto(`${projectUrl}/schedule`);
  await button(page, "Add an item to Living Room").click();
  await form(page, "Add item").getByLabel("What Is Needed").fill("Armchair");
  await form(page, "Add item").getByLabel("Quantity").fill("2");
  await form(page, "Add item").getByRole("button", { name: "Add Item" }).click();
  await button(page, "0 Options").click();
  const search = page.getByRole("search", { name: "Search the catalogue" }).filter(shown);
  await search.getByLabel("Add a Product From the Catalogue").fill("armchair");
  await search.getByRole("button", { name: "Search" }).click();
  await button(page, "Add Presentation Armchair as an option").click();
  await button(page, "Select Presentation Armchair").click();
  await expect(page.locator("dl > div", { hasText: "Selected So Far" }).locator("dd").filter(shown).first()).toHaveText("$6,600");

  // Build the presentation.
  await page.goto(`${projectUrl}/presentations`);
  await button(page, "Create Presentation").click();
  await expect(text(page, "Give the presentation a title")).toBeVisible();
  await form(page, "New presentation").getByLabel("Title").fill("Concept Presentation");
  await form(page, "New presentation").getByLabel("Opening Message").fill("Here is the direction for your living room.");
  await button(page, "Create Presentation").click();
  await page.waitForURL(/\/presentations\/[0-9a-f-]{36}$/);
  const builderUrl = page.url();
  const presentationId = builderUrl.split("/").pop()!;

  await button(page, "Publish to Clients").click();
  await expect(text(page, "Add at least one section before publishing.")).toBeVisible();
  await form(page, "Make a one time link").getByLabel("Who Is It For").fill("Sam Partner");
  await expect(button(page, "Make Link")).toBeDisabled();

  const add = form(page, "Add a section");
  await add.getByLabel("What to Add").selectOption("items");
  await add.getByRole("button", { name: "Add Section" }).click();
  await expect(text(page, "Choose which room's items to show")).toBeVisible();
  await add.getByLabel("Room", { exact: true }).selectOption({ label: "Living Room" });
  await add.getByRole("button", { name: "Add Section" }).click();
  await expect(text(page, "1. Living Room: Furniture and Finishes")).toBeVisible();
  await add.getByLabel("What to Add").selectOption("note");
  await add.getByRole("button", { name: "Add Section" }).click();
  await expect(text(page, "Give the note a heading")).toBeVisible();
  await add.getByLabel("Heading").fill("Welcome");
  await add.getByLabel("Note", { exact: true }).fill("Thank you for having us.");
  await add.getByRole("button", { name: "Add Section" }).click();
  await expect(text(page, "2. Welcome")).toBeVisible();
  await button(page, "Move Welcome up").click();
  await expect(text(page, "1. Welcome")).toBeVisible();

  // Invite the client, with validation. Nothing is sent until publishing.
  await page.goto(`${projectUrl}/presentations`);
  const invite = form(page, "Invite a client");
  await invite.getByLabel("Email Address").fill("nope");
  await invite.getByLabel("Mobile for Texts").fill("12345");
  await button(page, "Invite Client").click();
  await expect(text(page, "Enter the client's name")).toBeVisible();
  await expect(text(page, "Enter a valid email address")).toBeVisible();
  await expect(text(page, "Enter an Australian mobile")).toBeVisible();
  await invite.getByLabel("Client Name").fill(client.name);
  await invite.getByLabel("Email Address").fill(people.pmDesigner.email);
  await invite.getByLabel("Mobile for Texts").fill("0412 345 678");
  await button(page, "Invite Client").click();
  await expect(text(page, "That email belongs to someone on your team.")).toBeVisible();
  await invite.getByLabel("Email Address").fill(client.email);
  await button(page, "Invite Client").click();
  await expect(text(page, "Client invited. They will be told when you publish.")).toBeVisible();
  expect(mailTo(client.email)).toEqual([]);

  await page.goto(builderUrl);
  await button(page, "Publish to Clients").click();
  await expect(text(page, "Published. 1 client was told.")).toBeVisible();
  const notice = mailTo(client.email).at(-1)!;
  expect(notice.subject).toBe("Your Presentation Is Ready: Concept Presentation");
  expect(notice.text).toContain("/sign-in");
  expect(existsSync(smsCaptureFile) && readFileSync(smsCaptureFile, "utf8")).toContain('"to":"+61412345678"');

  // The client signs in and sees only their presentations.
  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  await clientSignIn(clientPage);
  await expect(clientPage.getByRole("link", { name: "Projects", exact: true }).filter(shown)).toHaveCount(0);
  await clientPage.getByRole("link", { name: "Presentations", exact: true }).filter(shown).click();
  await clientPage.getByRole("link", { name: /Concept Presentation/ }).filter(shown).click();
  await clientPage.waitForURL(/\/present\/view\//);
  await expect(clientPage.getByRole("heading", { level: 1 }).filter(shown)).toHaveText("Concept Presentation");
  await expect(text(clientPage, "Prepared for Priya Client.")).toBeVisible();
  await expect(text(clientPage, "Preview")).toHaveCount(0);

  await button(clientPage, "Next").click();
  await expect(clientPage.getByRole("heading", { name: "Welcome" }).filter(shown)).toBeVisible();
  await expect(button(clientPage, /^Approve/)).toHaveCount(0);
  await clientPage.keyboard.press("ArrowRight");
  await expect(clientPage.getByRole("heading", { name: "Living Room: Furniture and Finishes" }).filter(shown)).toBeVisible();
  await expect(text(clientPage, "Presentation Armchair, quantity 2")).toBeVisible();
  await expect(text(clientPage, "$6,600")).toHaveCount(2);

  // Trade information never reaches the client's page.
  // Checked in the raw page (which includes the data sent to the browser), not just the visible text.
  const html = await clientPage.content();
  for (const secret of ["Hidden Trade Supplier", "1,980", "3,960", "198000", "396000", "costCents", "marginExGst", "supplierName", "supplierId", "tradeCents"]) expect(html, secret).not.toContain(secret);
  const visible = await clientPage.locator("body").innerText();
  for (const word of ["margin", "Margin", "Costs You", "trade", "Trade", "discount"]) expect(visible, word).not.toContain(word);

  // Comment and approve one item.
  await button(clientPage, "Send Comment").click();
  await expect(text(clientPage, "Write a comment first")).toBeVisible();
  await clientPage.getByLabel("Add a Comment").filter(shown).fill("Could we see this in a darker fabric?");
  await button(clientPage, "Send Comment").click();
  await expect(text(clientPage, "Could we see this in a darker fabric?")).toBeVisible();
  await button(clientPage, "Approve Armchair").click();
  await expect(text(clientPage, /Approved by Priya Client/)).toBeVisible();
  await button(clientPage, "Ask for changes to Living Room: Furniture and Finishes").click();
  await clientPage.getByLabel("What Would You Like Changed?").filter(shown).fill("Happy with the chairs, need a rug option.");
  await button(clientPage, "Send to Designer").click();
  await expect(text(clientPage, /Declined by Priya Client/)).toBeVisible();

  // The designer is told, sees it all on the presentation, and the approved item is locked.
  await expect.poll(() => mailTo(people.pm.email).filter((m) => m.subject.includes("Priya Client")).length, { timeout: 15_000 }).toBe(3);
  expect(mailTo(people.pm.email).some((m) => m.subject === "Priya Client approved Armchair in Living Room: Furniture and Finishes: Concept Presentation")).toBe(true);
  await page.reload();
  await expect(text(page, "Armchair in Living Room: Furniture and Finishes:")).toBeVisible();
  await expect(text(page, "Happy with the chairs, need a rug option.")).toBeVisible();
  await expect(text(page, /Priya Client left a comment/)).toBeVisible();
  await button(page, "Reply").click();
  await page.getByLabel("Your Reply").filter(shown).fill("Yes, I will add a charcoal option.");
  await button(page, "Send Reply").click();
  await expect(text(page, "Yes, I will add a charcoal option.")).toBeVisible();
  await page.goto(`${projectUrl}/schedule`);
  await button(page, "1 Option").click();
  await expect(text(page, "Selected and Locked")).toBeVisible();
  await clientPage.reload();
  await button(clientPage, "Next").click();
  await button(clientPage, "Next").click();
  await expect(text(clientPage, "Yes, I will add a charcoal option.")).toBeVisible();

  // One time link: shown once, works once, can be cancelled.
  await page.goto(builderUrl);
  const linkForm = form(page, "Make a one time link");
  await button(page, "Make Link").click();
  await expect(text(page, "Enter who this link is for")).toBeVisible();
  await linkForm.getByLabel("Who Is It For").fill("Sam Partner");
  await button(page, "Make Link").click();
  const shareUrl = (await page.getByTestId("share-url").filter(shown).innerText()).trim();
  expect(shareUrl).toMatch(/\/present\/[A-Za-z0-9_-]{43}$/);
  await page.reload();
  await expect(page.getByTestId("share-url")).toHaveCount(0);
  await expect(text(page, /Sam Partner, Ready to use/)).toBeVisible();

  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  // Loading the page does not use the link. Pressing the button does.
  await guest.goto(shareUrl);
  await guest.reload();
  await button(guest, "Open Presentation").click();
  await guest.waitForURL(/\/present\/view\//);
  await expect(text(guest, "Prepared for Sam Partner.")).toBeVisible();
  for (const path of ["/dashboard", "/projects", new URL(projectUrl).pathname]) {
    await guest.goto(path);
    await expect(guest).toHaveURL(/\/sign-in$/);
  }
  await guest.goto(`/present/view/${presentationId}`);
  await expect(text(guest, "Prepared for Sam Partner.")).toBeVisible();

  const second = await (await browser.newContext()).newPage();
  await second.goto(shareUrl);
  await button(second, "Open Presentation").click();
  await expect(text(second, "This link has already been opened.")).toBeVisible();
  await second.goto(`/present/view/${presentationId}`);
  await expect(text(second, "This Presentation Is Not Available")).toBeVisible();
  await second.goto(shareUrl.replace(/.{6}$/, "AAAAAA"));
  await button(second, "Open Presentation").click();
  await expect(text(second, "This link is not valid.")).toBeVisible();

  await page.reload();
  await expect(text(page, /Sam Partner, Opened/)).toBeVisible();
  await button(page, "Cancel link for Sam Partner").click();
  await expect(text(page, "Link cancelled")).toBeVisible();
  await guest.reload();
  await expect(text(guest, "This Presentation Is Not Available")).toBeVisible();

  // Withdrawing hides it from the client straight away.
  await button(page, "Withdraw From Clients").click();
  await expect(text(page, "Withdrawn. Clients can no longer open it.")).toBeVisible();
  await clientPage.reload();
  await expect(text(clientPage, "This Presentation Is Not Available")).toBeVisible();
  await clientPage.goto("/portal");
  await expect(text(clientPage, "Nothing has been shared with you yet.")).toBeVisible();
  await clientPage.goto(new URL(projectUrl).pathname);
  await expect(clientPage).toHaveURL(/\/dashboard$/);

  await clientContext.close();
  await guestContext.close();
});
