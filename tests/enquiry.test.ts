import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { filterItems, inboxFilters, type InboxItem } from "@/lib/inbox/group";
import { checkEnquirySignature, enquiryLeadId, enquiryLeadValues, enquiryMeta, enquiryNote, enquiryOriginFrom, enquirySecret, pickEnquiryStudio, signEnquiry } from "@/lib/leads/enquiry";
import { leadSources } from "@/lib/leads/pipeline";
import { proposalTypes } from "@/lib/proposals/types";
import { budgetEstimateCents, cleanLine, contactConsentLabel, marketingConsentLabel, cleanText, enquiryBudgetRanges, enquiryHeardFrom, enquiryProjectTypes, enquirySchema, leadSourceFor, mobileMessage, normaliseMobile, type EnquiryPayload } from "@/lib/validation/enquiry";
import { email as sharedEmail, normaliseAuMobile, optionalAuMobile } from "@/lib/validation/common";
import { leadSchema } from "@/lib/validation/leads";

// Everyone here is made up.
const base: EnquiryPayload = {
  enquiryId: "3f1c2a9e-5b7d-4c1a-9e2f-0a1b2c3d4e5f",
  fullName: "Rowan Example",
  email: "rowan@example.com",
  message: "We have just bought a house and would love help with the living areas.",
  consent: true,
};
const parse = (over: Record<string, unknown> = {}) => enquirySchema.safeParse({ ...base, ...over });
const errorsFor = (over: Record<string, unknown>) => {
  const result = parse(over);
  return result.success ? {} : (z.flattenError(result.error).fieldErrors as Record<string, string[] | undefined>);
};
const good = (over: Record<string, unknown> = {}) => enquirySchema.parse({ ...base, ...over });

describe("enquiry mobile numbers", () => {
  it.each([
    ["0412 345 678", "+61412345678"],
    ["0412345678", "+61412345678"],
    ["04 1234 5678", "+61412345678"],
    ["+61 412 345 678", "+61412345678"],
    ["+61412345678", "+61412345678"],
    ["61 412 345 678", "+61412345678"],
    ["+61 (0)412 345 678", "+61412345678"],
    ["0412-345-678", "+61412345678"],
    ["  0412  345  678  ", "+61412345678"],
  ])("normalises %s", (given, expected) => {
    expect(normaliseMobile(given)).toBe(expected);
    expect(good({ mobile: given }).mobile).toBe(expected);
  });

  it.each(["07 3000 0000", "0312345678", "412 345 678", "0412 345 67", "0412 345 6789", "+1 415 555 0100", "+64 21 123 4567", "0512 345 678", "call me", "04123x5678"])("rejects %s with a clear message", (given) => {
    expect(normaliseMobile(given)).toBeNull();
    expect(errorsFor({ mobile: given }).mobile).toEqual([mobileMessage]);
  });

  it("is optional: missing, null and empty all mean no mobile", () => {
    expect(good().mobile).toBeUndefined();
    expect(good({ mobile: null }).mobile).toBeUndefined();
    expect(good({ mobile: "   " }).mobile).toBeUndefined();
  });
});

describe("enquiry email and required fields", () => {
  it("trims and lower cases the email", () => {
    expect(good({ email: "  Rowan.Example@Example.COM " }).email).toBe("rowan.example@example.com");
  });

  it.each(["", "rowan", "rowan@", "@example.com", "rowan@example", "rowan example@example.com"])("rejects the email %s", (email) => {
    expect(errorsFor({ email }).email?.length).toBeGreaterThan(0);
  });

  it("needs a name, an email, a message, an id and consent", () => {
    const errors = z.flattenError(enquirySchema.safeParse({}).error!).fieldErrors as Record<string, string[] | undefined>;
    expect(errors.fullName).toEqual(["Enter your full name"]);
    expect(errors.email).toEqual(["Enter your email address"]);
    expect(errors.message).toEqual(["Tell us a little about your project"]);
    expect(errors.enquiryId).toEqual(["Send the enquiry's id"]);
    expect(errors.consent).toEqual(["Please agree to be contacted about your enquiry"]);
  });

  it("refuses consent that is not exactly true", () => {
    for (const consent of [false, "true", 1, null]) expect(errorsFor({ consent }).consent).toEqual(["Please agree to be contacted about your enquiry"]);
  });

  it("refuses a blank name or message and one that is too long", () => {
    expect(errorsFor({ fullName: " " }).fullName).toEqual(["Enter your full name"]);
    expect(errorsFor({ message: " \n " }).message).toEqual(["Tell us a little about your project"]);
    expect(errorsFor({ message: "a".repeat(4001) }).message).toEqual(["Keep your message under 4,000 characters"]);
    expect(parse({ message: "a".repeat(4000) }).success).toBe(true);
  });

  it("needs the enquiry id to be a UUID, and lower cases it", () => {
    expect(errorsFor({ enquiryId: "not-an-id" }).enquiryId).toEqual(["The enquiry id must be a UUID"]);
    expect(good({ enquiryId: "3F1C2A9E-5B7D-4C1A-9E2F-0A1B2C3D4E5F" }).enquiryId).toBe(base.enquiryId);
  });

  it("drops fields it does not know", () => {
    expect(good({ admin: true, studioId: "another" })).not.toHaveProperty("admin");
    expect(good({ studioId: "another" })).not.toHaveProperty("studioId");
  });
});

describe("enquiry lists", () => {
  it("accepts every project type and defaults to not sure", () => {
    for (const type of enquiryProjectTypes) expect(good({ projectType: type.value }).projectType).toBe(type.value);
    expect(good().projectType).toBe("not_sure");
    expect(good({ projectType: "" }).projectType).toBe("not_sure");
    expect(errorsFor({ projectType: "kitchen" }).projectType).toEqual(["Choose the kind of project from the list"]);
  });

  it("offers every proposal type the platform has", () => {
    expect(enquiryProjectTypes.map((t) => t.value).filter((v) => v !== "not_sure")).toEqual([...proposalTypes]);
  });

  it("maps each budget band to an estimate in whole cents", () => {
    expect(budgetEstimateCents("under_10k")).toBe(1_000_000);
    expect(budgetEstimateCents("10k_to_25k")).toBe(1_750_000);
    expect(budgetEstimateCents("25k_to_50k")).toBe(3_750_000);
    expect(budgetEstimateCents("50k_to_100k")).toBe(7_500_000);
    expect(budgetEstimateCents("100k_to_250k")).toBe(17_500_000);
    expect(budgetEstimateCents("over_250k")).toBe(25_000_000);
    expect(budgetEstimateCents("not_sure")).toBeNull();
    expect(budgetEstimateCents(undefined)).toBeNull();
    for (const band of enquiryBudgetRanges) expect(band.estimateCents === null || Number.isInteger(band.estimateCents)).toBe(true);
  });

  it("refuses a band, timing or answer that is not on its list", () => {
    expect(errorsFor({ budgetRange: "heaps" }).budgetRange).toEqual(["Choose a budget range from the list"]);
    expect(errorsFor({ timing: "yesterday" }).timing).toEqual(["Choose the timing from the list"]);
    expect(errorsFor({ heardFrom: "billboard" }).heardFrom).toEqual(["Choose how you heard about us from the list"]);
    expect(good({ budgetRange: "", timing: null }).budgetRange).toBeUndefined();
  });

  it("maps how they heard onto a lead source, and no answer onto the website", () => {
    const sources = leadSources.map((s) => s.value) as string[];
    for (const item of enquiryHeardFrom) expect(sources).toContain(item.source);
    expect(leadSourceFor(undefined)).toBe("website");
    expect(leadSourceFor("google")).toBe("website");
    expect(leadSourceFor("instagram")).toBe("instagram");
    expect(leadSourceFor("referral")).toBe("referral");
    expect(leadSourceFor("past_client")).toBe("repeat_client");
    expect(leadSourceFor("pinterest")).toBe("other");
  });

  it("tidies rooms: trimmed, blanks and repeats dropped", () => {
    expect(good({ rooms: [" Living Room ", "", "Kitchen", "Living Room"] }).rooms).toEqual(["Living Room", "Kitchen"]);
    expect(good().rooms).toEqual([]);
    expect(errorsFor({ rooms: "Living Room" }).rooms).toEqual(["Send the rooms as a list"]);
    expect(errorsFor({ rooms: Array.from({ length: 21 }, (_, i) => `Room ${i}`) }).rooms).toEqual(["List up to 20 rooms"]);
    expect(errorsFor({ rooms: ["a".repeat(61)] }).rooms).toEqual(["Keep each room under 60 characters"]);
  });
});

describe("enquiry cleaning", () => {
  it("removes control characters and invisible marks", () => {
    expect(cleanLine("Row\u0000an\u0007 \u200BExample\u202E")).toBe("Rowan Example");
    expect(cleanText("Line one\r\n\r\n\r\n\r\nLine two\u0008")).toBe("Line one\n\nLine two");
  });

  it("never keeps HTML, even when tags are nested to survive one pass", () => {
    expect(cleanText('Hello <b>there</b><script>alert("x")</script>')).toBe('Hello therealert("x")');
    expect(cleanText("<<b>script>bad<</b>/script>")).toBe("bad");
    expect(cleanText("<scr<b>ipt>bad</scr</b>ipt>")).not.toMatch(/<[a-z/]/i);
    expect(cleanText("<!-- hidden -->Hi <img src=x onerror=alert(1)>")).toBe("Hi");
    expect(good({ fullName: "<i>Rowan</i> Example", message: "<p>Hello</p>" })).toMatchObject({ fullName: "Rowan Example", message: "Hello" });
  });

  it("leaves ordinary comparisons alone", () => {
    expect(cleanText("Budget is < 50k and > 20k")).toBe("Budget is < 50k and > 20k");
  });

  it("keeps a name on one line so it cannot break an email subject", () => {
    expect(good({ fullName: "Rowan\r\nBcc: someone@example.com" }).fullName).toBe("Rowan Bcc: someone@example.com");
  });

  it("drops context it cannot use instead of refusing the enquiry", () => {
    const e = good({ context: { pageUrl: "https://studio.example/contact?utm_source=instagram", referrer: "javascript:alert(1)", utmSource: " instagram ", utmMedium: 7, utmCampaign: "x".repeat(300) } });
    expect(e.context).toEqual({ pageUrl: "https://studio.example/contact?utm_source=instagram", referrer: undefined, utmSource: "instagram", utmMedium: undefined, utmCampaign: "x".repeat(120), utmTerm: undefined, utmContent: undefined });
    expect(good({ context: "nonsense" }).context).toBeUndefined();
    expect(good({ context: { pageUrl: `https://studio.example/${"a".repeat(600)}` } }).context?.pageUrl).toBeUndefined();
  });
});

describe("enquiry signature", () => {
  const secret = "unit-test-enquiry-secret-0123456789";
  const body = JSON.stringify(base);
  const now = Date.parse("2026-12-19T02:00:00Z");
  const timestamp = String(Math.floor(now / 1000));
  const signature = signEnquiry(secret, timestamp, body);
  const check = (over: Partial<Parameters<typeof checkEnquirySignature>[0]> = {}) => checkEnquirySignature({ secret, timestamp, signature, body, now, ...over });

  it("accepts a correct signature, with or without the sha256= prefix and in either case", () => {
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    expect(check()).toBe("ok");
    expect(check({ signature: `sha256=${signature}` })).toBe("ok");
    expect(check({ signature: signature.toUpperCase() })).toBe("ok");
  });

  it("refuses a wrong signature, a changed body, a changed timestamp and another secret", () => {
    expect(check({ signature: signature.replace(/.$/, (c) => (c === "0" ? "1" : "0")) })).toBe("bad");
    expect(check({ body: `${body} ` })).toBe("bad");
    expect(check({ timestamp: String(Number(timestamp) + 1) })).toBe("bad");
    expect(check({ secret: "another-secret-entirely-0123456789" })).toBe("bad");
    expect(check({ signature: "not hex" })).toBe("bad");
    expect(check({ signature: signature.slice(0, 32) })).toBe("bad");
    expect(check({ timestamp: "soon" })).toBe("bad");
  });

  it("refuses anything older than five minutes or from the future", () => {
    const at = (seconds: number) => {
      const t = String(Math.floor(now / 1000) + seconds);
      return check({ timestamp: t, signature: signEnquiry(secret, t, body) });
    };
    expect(at(-299)).toBe("ok");
    expect(at(-301)).toBe("stale");
    expect(at(299)).toBe("ok");
    expect(at(301)).toBe("stale");
    // Milliseconds instead of seconds is a common mistake. It is refused, never read as a time.
    expect(check({ timestamp: String(now), signature: signEnquiry(secret, String(now), body) })).toBe("bad");
  });

  it("refuses when the secret, the timestamp or the signature is missing", () => {
    expect(check({ secret: null })).toBe("missing");
    expect(check({ secret: "" })).toBe("missing");
    expect(check({ timestamp: null })).toBe("missing");
    expect(check({ signature: null })).toBe("missing");
  });

  it("treats an unset or very short secret as switched off", () => {
    expect(enquirySecret(undefined)).toBeNull();
    expect(enquirySecret("")).toBeNull();
    expect(enquirySecret("short")).toBeNull();
    expect(enquirySecret(`  ${secret}  `)).toBe(secret);
  });
});

describe("enquiry studio", () => {
  const anju = { slug: "studio-anju", name: "Sample Studio" };
  const second = { slug: "second-studio", name: "Second Studio" };
  const test = { slug: "e2e-studio", name: "E2E Studio" };

  it("uses the named studio, and nothing when the name matches none", () => {
    expect(pickEnquiryStudio([anju, second, test], "second-studio")).toBe(second);
    expect(pickEnquiryStudio([anju, test], "e2e-studio")).toBe(test);
    expect(pickEnquiryStudio([anju], "missing")).toBeNull();
  });

  it("falls back to the only real studio, ignoring test studios", () => {
    expect(pickEnquiryStudio([anju, test], undefined)).toBe(anju);
    expect(pickEnquiryStudio([anju, second], "")).toBeNull();
    expect(pickEnquiryStudio([test], null)).toBeNull();
    expect(pickEnquiryStudio([], undefined)).toBeNull();
  });
});

describe("enquiry idempotency", () => {
  const studio = "0b8f6c1e-2d3a-4b5c-8d7e-9f0a1b2c3d4e";
  const other = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";

  it("gives the same enquiry the same lead id every time, whatever the letter case", () => {
    const id = enquiryLeadId(studio, base.enquiryId);
    expect(enquiryLeadId(studio, base.enquiryId)).toBe(id);
    expect(enquiryLeadId(studio, base.enquiryId.toUpperCase())).toBe(id);
    expect(z.uuid().safeParse(id).success).toBe(true);
  });

  it("gives a different id to another enquiry and to another studio", () => {
    const id = enquiryLeadId(studio, base.enquiryId);
    expect(enquiryLeadId(studio, "9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a")).not.toBe(id);
    expect(enquiryLeadId(other, base.enquiryId)).not.toBe(id);
  });

  it("never uses the website's own id as the row id", () => {
    expect(enquiryLeadId(studio, base.enquiryId)).not.toBe(base.enquiryId);
  });

  it("a retried post with changed answers still asks for the same row", () => {
    const at = new Date("2026-12-19T02:00:00Z");
    const first = enquiryLeadValues(studio, good(), at);
    const retry = enquiryLeadValues(studio, good({ message: "A different message on the retry." }), new Date(at.getTime() + 5000));
    expect(retry.id).toBe(first.id);
  });
});

describe("enquiry as a lead", () => {
  const studio = "0b8f6c1e-2d3a-4b5c-8d7e-9f0a1b2c3d4e";
  const at = new Date("2026-12-19T02:00:00Z");
  const full = good({
    mobile: "0412 345 678",
    suburb: "Exampleton",
    projectType: "full_interior_design",
    rooms: ["Living Room", "Kitchen"],
    budgetRange: "50k_to_100k",
    timing: "within_3_months",
    heardFrom: "instagram",
    message: "We have just bought a house.\n\nWe would love help with the living areas.",
    context: { pageUrl: "https://studio.example/contact", referrer: "https://www.instagram.com/", utmSource: "instagram", utmMedium: "social", utmCampaign: "summer" },
  });

  it("writes a tidy note: when, the message, then each answer on its own line", () => {
    expect(enquiryNote(full, at)).toBe(
      [
        "Website enquiry, received 19 Dec 2026.",
        "",
        "We have just bought a house.",
        "",
        "We would love help with the living areas.",
        "",
        "Suburb: Exampleton",
        "Project Type: Full Interior Design",
        "Budget Range: $50,000 to $100,000",
        "Timing: Within 3 Months",
        "Heard About the Studio: Instagram",
        "Agreed to Be Contacted: Yes",
        "Asked for News and Offers: No",
      ].join("\n"),
    );
  });

  it("leaves out answers that were not given", () => {
    expect(enquiryNote(good(), at)).toBe(["Website enquiry, received 19 Dec 2026.", "", base.message, "", "Project Type: Not Sure Yet", "Agreed to Be Contacted: Yes", "Asked for News and Offers: No"].join("\n"));
    expect(enquiryNote(good({ marketingConsent: true }), at)).toContain("Agreed to Be Contacted: Yes\nAsked for News and Offers: Yes");
  });

  it("has no dashes or HTML, and always fits the lead form's notes field", () => {
    const longest = enquiryNote(good({ ...full, message: "a".repeat(4000), suburb: "b".repeat(80) }), at);
    expect(/[\u2013\u2014<>]/.test(longest)).toBe(false);
    expect(longest.length).toBeLessThan(6000);
    expect(leadSchema.shape.notes.safeParse(longest).success).toBe(true);
  });

  it("becomes a new lead in the given studio with the mapped source, type, rooms and budget", () => {
    expect(enquiryLeadValues(studio, full, at)).toMatchObject({
      studioId: studio,
      clientName: "Rowan Example",
      email: "rowan@example.com",
      phone: "+61412345678",
      source: "instagram",
      proposalType: "full_interior_design",
      rooms: ["Living Room", "Kitchen"],
      budgetCents: 7_500_000,
      status: "new",
      createdAt: at,
    });
    expect(enquiryLeadValues(studio, good(), at)).toMatchObject({ source: "website", proposalType: null, phone: null, budgetCents: null, rooms: [] });
  });

  it("keeps where it came from with the lead's activity, and reads it back for the lead page", () => {
    const meta = enquiryMeta(full);
    expect(meta).toEqual({ enquiryId: base.enquiryId, name: "Rowan Example", pageUrl: "https://studio.example/contact", referrer: "https://www.instagram.com/", utmSource: "instagram", utmMedium: "social", utmCampaign: "summer", budgetRange: "50k_to_100k", timing: "within_3_months", heardFrom: "instagram" });
    expect(enquiryOriginFrom(meta, at)).toEqual({ receivedAt: at, pageUrl: "https://studio.example/contact", pageLabel: "studio.example/contact", referrer: "www.instagram.com", campaign: "instagram, social, summer", marketingConsent: false });
    expect(enquiryMeta(good())).toEqual({ enquiryId: base.enquiryId, name: "Rowan Example" });
    // The tick for news and offers is kept with the lead, and only a real true reads back as yes.
    expect(enquiryMeta(good({ marketingConsent: true }))).toEqual({ enquiryId: base.enquiryId, name: "Rowan Example", marketingConsent: true });
    expect(enquiryOriginFrom(enquiryMeta(good({ marketingConsent: true })), at).marketingConsent).toBe(true);
    expect(enquiryOriginFrom({ marketingConsent: "true" }, at).marketingConsent).toBe(false);
  });

  it("never offers a saved address as a link unless it is a web address", () => {
    expect(enquiryOriginFrom({ pageUrl: "javascript:alert(1)", referrer: 42 }, at)).toEqual({ receivedAt: at, pageUrl: null, pageLabel: null, referrer: null, campaign: null, marketingConsent: false });
    expect(enquiryOriginFrom(null, at).pageUrl).toBeNull();
    expect(enquiryOriginFrom({ pageUrl: "https://studio.example/" }, at).pageLabel).toBe("studio.example");
  });
});

describe("enquiries in the inbox", () => {
  it("has its own filter", () => {
    const item: InboxItem = { id: "enquiry:1", kind: "enquiry", title: "New Enquiry From Rowan Example", detail: "", projectName: "Leads", at: "2026-12-19T02:00:00Z", href: "/leads/1" };
    expect(inboxFilters.some((f) => (f.kinds as readonly string[]).includes("enquiry"))).toBe(true);
    expect(filterItems([item], "enquiry")).toEqual([item]);
    expect(filterItems([item], "message")).toEqual([]);
  });
});

// lib/validation/enquiry.ts is copied to the website as is, so it imports nothing but zod and keeps its own mobile
// and email rules. These cases prove those rules judge a value the same way as the shared validators the app uses.
describe("enquiry rules agree with the shared validators", () => {
  it("imports nothing but zod, so the website can copy the file", () => {
    const source = readFileSync(join(process.cwd(), "lib", "validation", "enquiry.ts"), "utf8");
    const imports = [...source.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']|\brequire\(\s*["']([^"']+)["']\s*\)|\bimport\(\s*["']([^"']+)["']\s*\)/gm)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]);
    expect(imports).toEqual(["zod"]);
  });

  const mobiles = [
    "0412 345 678",
    "0412345678",
    "04 1234 5678",
    "+61 412 345 678",
    "+61412345678",
    "61 412 345 678",
    "61412345678",
    "+61 (0)412 345 678",
    "+61 0412 345 678",
    "610412345678",
    "(0412) 345 678",
    "0412-345-678",
    "0412.345.678",
    "  0412  345  678  ",
    "0499 999 999",
    "07 3000 0000",
    "0312345678",
    "+61 7 3000 0000",
    "1300 123 456",
    "412 345 678",
    "0412 345 67",
    "0412 345 6789",
    "00412 345 678",
    "+610 0412 345 678",
    "++61412345678",
    "+1 415 555 0100",
    "+64 21 123 4567",
    "0512 345 678",
    "call me",
    "04123x5678",
    "0412/345/678",
    "0412_345_678",
  ];

  it.each(mobiles)("judges the mobile %s the same way", (given) => {
    const shared = optionalAuMobile.safeParse(given);
    const enquiry = parse({ mobile: given });
    expect(normaliseMobile(given)).toBe(normaliseAuMobile(given));
    expect(enquiry.success).toBe(shared.success);
    if (enquiry.success && shared.success) expect(enquiry.data.mobile).toBe(shared.data);
  });

  it("treats an empty mobile as no mobile in both", () => {
    for (const given of ["", "   "]) {
      expect(optionalAuMobile.parse(given)).toBe("");
      expect(good({ mobile: given }).mobile).toBeUndefined();
    }
  });

  const emails = [
    "rowan@example.com",
    "  Rowan.Example@Example.COM ",
    "rowan+home@example.com.au",
    "r.o-w_an@sub.example.co",
    "rowan@example.studio",
    "o'brien@example.com",
    `${"a".repeat(64)}@example.com`,
    `${"a".repeat(243)}@example.com`,
    "",
    "   ",
    "rowan",
    "rowan@",
    "@example.com",
    "rowan@example",
    "rowan example@example.com",
    "rowan@exa mple.com",
    "rowan@@example.com",
    "rowan@example..com",
    ".rowan@example.com",
    "rowan.@example.com",
    "rowan@-example.com",
    "rowan@example.com.",
    "rowan@example.c",
    "Rowan Example <rowan@example.com>",
    "rowan@example.com, sam@example.com",
    "mailto:rowan@example.com",
    `${"a".repeat(250)}@example.com`,
  ];

  it.each(emails)("judges the email %j the same way", (given) => {
    const shared = sharedEmail.safeParse(given);
    const enquiry = parse({ email: given });
    expect(enquiry.success).toBe(shared.success);
    if (enquiry.success && shared.success) expect(enquiry.data.email).toBe(shared.data);
  });
});

describe("the two ticks on the enquiry form", () => {
  it("needs the tick to be contacted, which is never consent to marketing", () => {
    expect(errorsFor({ consent: false }).consent).toEqual(["Please agree to be contacted about your enquiry"]);
    expect(good().marketingConsent).toBe(false);
  });

  it("treats the news and offers tick as off unless it is exactly true", () => {
    for (const off of [undefined, null, false]) expect(good({ marketingConsent: off }).marketingConsent, String(off)).toBe(false);
    expect(good({ marketingConsent: true }).marketingConsent).toBe(true);
    for (const wrong of ["true", "on", "yes", 1]) expect(errorsFor({ marketingConsent: wrong }).marketingConsent, String(wrong)).toEqual(["Send true only when the box for news and offers was ticked"]);
  });

  it("gives the website the words to show beside each box", () => {
    expect(contactConsentLabel).toBe("I agree to be contacted about my enquiry.");
    expect(marketingConsentLabel).toBe("I would also like to receive news and offers by email. I can unsubscribe at any time.");
  });
});
