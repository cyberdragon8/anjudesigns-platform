import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { enquirySecret, enquiryStudioSlug } from "../playwright.config";
import { mailTo, people, signIn, testStudios } from "./fixtures";

// The website enquiry intake: a signed post becomes one lead in the studio named by ENQUIRY_STUDIO_SLUG.
// The studio here is the throwaway one, and everyone is made up. Emails end in studioanju.test.

const shown = { visible: true } as const;
const region = (page: Page, name: string) => page.getByRole("region", { name }).filter(shown);
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter(shown);
const address = "/api/public/enquiry";

// Signed the way the website does it: HMAC SHA-256 of "timestamp.body" with the shared secret, as hex.
function signed(body: string, opts: { secret?: string; at?: number } = {}) {
  const timestamp = String(Math.floor((opts.at ?? Date.now()) / 1000));
  const signature = createHmac("sha256", opts.secret ?? enquirySecret).update(`${timestamp}.${body}`).digest("hex");
  return { "content-type": "application/json", "x-enquiry-timestamp": timestamp, "x-enquiry-signature": signature };
}

const post = (request: APIRequestContext, body: string, headers: Record<string, string>) => request.post(address, { data: body, headers });

test("enquiry: a signed website enquiry becomes one lead, with emails, an inbox item and its source shown", async ({ page, request }) => {
  test.setTimeout(240_000);
  expect(enquiryStudioSlug).toBe(testStudios.main);

  const tag = randomUUID().slice(0, 8);
  const enquirer = { name: `Quinn Enquirer ${tag}`, email: `e2e-enquirer-${tag}@studioanju.test` };
  const message = `We have just bought a house and would love help with the living areas. Reference ${tag}.`;
  const enquiry = {
    enquiryId: randomUUID(),
    fullName: `  ${enquirer.name}  `,
    email: enquirer.email.toUpperCase(),
    mobile: "0400 000 000",
    suburb: "Exampleton",
    projectType: "full_interior_design",
    rooms: ["Living Room", "Dining Room"],
    budgetRange: "50k_to_100k",
    timing: "within_3_months",
    heardFrom: "instagram",
    message: `<p>${message}</p>`,
    consent: true,
    context: { pageUrl: "https://www.studioanju.test/contact?utm_source=instagram", referrer: "https://www.instagram.com/", utmSource: "instagram", utmMedium: "social", utmCampaign: `e2e-${tag}` },
  };
  const body = JSON.stringify(enquiry);
  const adminMailBefore = mailTo(people.pm.email).length;

  // Unsigned, wrongly signed, stale and tampered posts are all refused, and say nothing about why.
  const unsigned = await post(request, body, { "content-type": "application/json" });
  expect(unsigned.status()).toBe(401);
  const wrongSecret = await post(request, body, signed(body, { secret: "not-the-shared-secret-at-all-000000" }));
  expect(wrongSecret.status()).toBe(401);
  expect(await wrongSecret.json()).toEqual({ ok: false, error: "The signature is missing, wrong or out of date." });
  expect((await post(request, body, signed(body, { at: Date.now() - 6 * 60 * 1000 }))).status()).toBe(401);
  expect((await post(request, body.replace(enquirer.email.toUpperCase(), "someone-else@studioanju.test"), signed(body))).status()).toBe(401);

  // Only JSON is read, and only up to 32 KB.
  expect((await post(request, body, { ...signed(body), "content-type": "text/plain" })).status()).toBe(415);
  const huge = JSON.stringify({ ...enquiry, message: "a".repeat(40_000) });
  expect((await post(request, huge, signed(huge))).status()).toBe(413);

  // A signed post with a bad field is told which field, and makes nothing.
  const landline = JSON.stringify({ ...enquiry, enquiryId: randomUUID(), mobile: "07 3000 0000", consent: false });
  const invalid = await post(request, landline, signed(landline));
  expect(invalid.status()).toBe(422);
  const problems = await invalid.json();
  expect(problems.ok).toBe(false);
  expect(problems.fieldErrors.mobile).toEqual(["Enter an Australian mobile number, like 0412 345 678 or +61 412 345 678"]);
  expect(problems.fieldErrors.consent).toEqual(["Please agree to be contacted about your enquiry"]);

  // The real thing: made once.
  const first = await post(request, body, signed(body));
  expect(first.status()).toBe(201);
  expect(await first.json()).toEqual({ ok: true });
  expect(first.headers()["access-control-allow-origin"]).toBeUndefined();
  expect(first.headers()["set-cookie"]).toBeUndefined();

  // The website retries the same enquiry, freshly signed. It is acknowledged and nothing new is made.
  const again = await post(request, body, signed(body, { at: Date.now() + 2000 }));
  expect(again.status()).toBe(200);
  expect(await again.json()).toEqual({ ok: true });

  // The person who enquired is thanked once, in the studio's name, and told why they got the email.
  await expect.poll(() => mailTo(enquirer.email).length, { timeout: 20_000 }).toBe(1);
  const thanks = mailTo(enquirer.email)[0];
  expect(thanks.subject).toBe("Thank You for Your Enquiry, Quinn");
  expect(thanks.text).toContain("Thank you for getting in touch with E2E Studio.");
  // The footer is added once by the shared sender: who sent it and why, with no unsubscribe link on a service message.
  expect(thanks.text).toContain("\n--\nSent by ");
  expect(thanks.text).toContain("You are receiving this because you sent E2E Studio an enquiry.");
  expect(thanks.text.match(/You are receiving this because/g)).toHaveLength(1);
  expect(thanks.text).not.toContain("You received this email because");
  expect(thanks.text).not.toContain("Unsubscribe");
  expect(/[\u2013\u2014]/.test(thanks.text)).toBe(false);

  // The studio admin is told once, with a link to the lead, and a reply goes to the person who enquired.
  const notices = () => mailTo(people.pm.email).slice(adminMailBefore).filter((m) => m.subject === `New Enquiry From ${enquirer.name}`);
  await expect.poll(() => notices().length, { timeout: 20_000 }).toBe(1);
  const notice = notices()[0];
  expect(notice.replyTo).toBe(enquirer.email);
  expect(notice.text).toContain(message);
  expect(notice.text).not.toContain("<p>");
  expect(notice.text).toContain("You are receiving this because you are a studio admin at E2E Studio and a new enquiry arrived through its website.");
  const leadPath = notice.text.match(/\/leads\/[0-9a-f-]{36}/)?.[0];
  expect(leadPath).toBeTruthy();
  // A designer in the same studio is not emailed about enquiries.
  expect(mailTo(people.pmDesigner.email).filter((m) => m.subject === `New Enquiry From ${enquirer.name}`)).toHaveLength(0);

  // Give any stray second email time to show, then check there is still one of each.
  await page.waitForTimeout(1500);
  expect(mailTo(enquirer.email)).toHaveLength(1);
  expect(notices()).toHaveLength(1);

  // The admin sees one lead on the board, under New.
  await signIn(page, people.pm.email);
  await page.goto("/leads");
  const card = region(page, "New").getByRole("link", { name: new RegExp(`^${enquirer.name}, New`) });
  await expect(card).toHaveCount(1);

  // It is in the inbox for the admin.
  await page.goto("/inbox");
  await expect(text(page, `New Enquiry From ${enquirer.name}`).first()).toBeVisible();

  // The lead page shows where it came from and what they said, with the mobile in one form.
  await page.goto(leadPath!);
  await expect(page.getByRole("heading", { level: 1 }).filter(shown)).toHaveText(enquirer.name);
  const origin = page.getByLabel("Where this lead came from").filter(shown);
  await expect(origin).toContainText("From the Website Enquiry Form");
  await expect(origin.getByRole("link", { name: "www.studioanju.test/contact" })).toHaveAttribute("href", "https://www.studioanju.test/contact?utm_source=instagram");
  await expect(origin).toContainText("Heard about the studio through Instagram");
  // The required tick is contact about this enquiry only. It is not consent to news and offers.
  await expect(origin).toContainText("Agreed to be contacted about this enquiry only. Did not ask for news and offers");
  await expect(text(page, /Asked for News and Offers: No/)).toBeVisible();
  await expect(page.getByRole("link", { name: enquirer.email }).filter(shown)).toBeVisible();
  await expect(page.getByRole("link", { name: "+61400000000" }).filter(shown)).toBeVisible();
  await expect(text(page, message)).toBeVisible();
  await expect(text(page, /Budget Range: \$50,000 to \$100,000/)).toBeVisible();
  await expect(text(page, /Timing: Within 3 Months/)).toBeVisible();
  await expect(text(page, "Dining Room").first()).toBeVisible();
  await expect(text(page, "Enquiry received from the website enquiry form")).toBeVisible();
  await expect(text(page, "$75,000").first()).toBeVisible();

  // The other studio never sees it.
  await page.context().clearCookies();
  await signIn(page, people.admin.email);
  await page.goto(leadPath!);
  await expect(text(page, enquirer.name)).toHaveCount(0);
  await expect(text(page, "From the Website Enquiry Form")).toHaveCount(0);
  await page.goto("/leads");
  await expect(text(page, enquirer.name)).toHaveCount(0);
});

test("enquiry: the separate news and offers tick is optional, must be exactly true, and is shown on the lead", async ({ page, request }) => {
  test.setTimeout(180_000);
  const tag = randomUUID().slice(0, 8);
  const enquirer = { name: `Marlo Enquirer ${tag}`, email: `e2e-enquirer-news-${tag}@studioanju.test` };
  const enquiry = { enquiryId: randomUUID(), fullName: enquirer.name, email: enquirer.email, message: `A hallway to furnish. Reference ${tag}.`, consent: true };

  // Anything but a real true or false is refused, so a form cannot tick it by accident.
  const wrong = JSON.stringify({ ...enquiry, marketingConsent: "yes" });
  const refused = await post(request, wrong, signed(wrong));
  expect(refused.status()).toBe(422);
  expect((await refused.json()).fieldErrors.marketingConsent).toEqual(["Send true only when the box for news and offers was ticked"]);

  const body = JSON.stringify({ ...enquiry, marketingConsent: true });
  expect((await post(request, body, signed(body))).status()).toBe(201);

  const notices = () => mailTo(people.pm.email).filter((m) => m.subject === `New Enquiry From ${enquirer.name}`);
  await expect.poll(() => notices().length, { timeout: 20_000 }).toBe(1);
  const leadPath = notices()[0].text.match(/\/leads\/[0-9a-f-]{36}/)?.[0];
  expect(leadPath).toBeTruthy();

  await signIn(page, people.pm.email);
  await page.goto(leadPath!);
  await expect(page.getByRole("heading", { level: 1 }).filter(shown)).toHaveText(enquirer.name);
  await expect(page.getByLabel("Where this lead came from").filter(shown)).toContainText("Agreed to be contacted about this enquiry, and asked for news and offers");
  await expect(text(page, /Asked for News and Offers: Yes/)).toBeVisible();
});
