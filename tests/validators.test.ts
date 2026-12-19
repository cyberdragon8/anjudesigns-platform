import { describe, expect, it } from "vitest";
import {
  abn,
  auMobile,
  auPhone,
  email,
  formatAbn,
  formatAuMobile,
  formatAuPhone,
  isAbn,
  isEmailAddress,
  isWebUrl,
  messages,
  money,
  normaliseAuMobile,
  normaliseAuPhone,
  optionalAbn,
  optionalAuMobile,
  optionalAuPhone,
  optionalEmail,
  optionalMoney,
  optionalPercent,
  optionalPostcode,
  optionalUrl,
  percent,
  percentToBps,
  postcode,
  telHref,
  url,
} from "@/lib/validation/common";
import { addressListError, composeSchema, signatureSchema, tradeSchema } from "@/lib/validation/mail";
import { clientSchema } from "@/lib/validation/projects";
import { inviteSchema } from "@/lib/validation/presentations";
import { studioSectionSchema } from "@/lib/validation/proposals";

// Phone numbers here are from the ranges the regulator keeps for fiction: 0491 570 xxx mobiles and 5550 xxxx landlines.

const message = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, value: unknown) => schema.safeParse(value).error?.issues[0]?.message;

describe("email", () => {
  it("accepts ordinary addresses, trimmed and lower cased", () => {
    expect(email.parse("  Name@Example.COM ")).toBe("name@example.com");
    for (const ok of ["a@b.co", "first.last@example.com.au", "name+tag@example.com", "o'brien@example.com", "n_1-2@sub.example.org"]) expect(email.safeParse(ok).success, ok).toBe(true);
  });
  it("rejects anything that is not one address", () => {
    for (const bad of ["", " ", "name", "name@", "@example.com", "name@example", "name@@example.com", "name example@example.com", "name@exam ple.com", "name@example.c", "name@.com", ".name@example.com", "na..me@example.com", "name@example.com, other@example.com", "Name <name@example.com>", "name@example.com."])
      expect(message(email, bad), bad).toBe(messages.email);
    expect(messages.email).toBe("Enter an email address like name@example.com");
  });
  it("rejects an address that is too long", () => {
    expect(message(email, `${"a".repeat(250)}@example.com`)).toBe("That email address is too long");
  });
  it("allows empty only in the optional kind", () => {
    expect(optionalEmail.parse("  ")).toBe("");
    expect(optionalEmail.parse("Orders@Example.com")).toBe("orders@example.com");
    expect(message(optionalEmail, "orders@")).toBe(messages.email);
  });
  it("answers yes or no for one address", () => {
    expect(isEmailAddress("name@example.com")).toBe(true);
    expect(isEmailAddress("name@example")).toBe(false);
    expect(isEmailAddress(null)).toBe(false);
  });
});

describe("Australian mobile", () => {
  const accepted = ["0491 570 156", "0491570156", "+61 491 570 156", "+61491570156", "61 491 570 156", "61491570156", "0491-570-156", "(0491) 570 156", "+61 (0) 491 570 156", "+61 (491) 570-156", " 0491 570 156 ", "0491.570.156", "04 9157 0156"];
  it("accepts every usual way of typing one and stores +614xxxxxxxx", () => {
    for (const typed of accepted) {
      expect(normaliseAuMobile(typed), typed).toBe("+61491570156");
      expect(auMobile.parse(typed), typed).toBe("+61491570156");
    }
  });
  it("rejects landlines, short or long numbers, other countries and words", () => {
    const rejected = ["", "02 5550 1234", "(07) 5550 1234", "+61 2 5550 1234", "0491 570 15", "0491 570 1567", "491 570 156", "0591 570 156", "+1 415 555 0100", "+44 7700 900123", "+64 21 123 4567", "1300 975 707", "13 12 34", "call me", "0491 570 15a", "0491 570 156 ext 2", "++61491570156", "+61 491 570 156 7", "00 61 491 570 156"];
    for (const typed of rejected) {
      expect(normaliseAuMobile(typed), typed).toBeNull();
      expect(message(auMobile, typed), typed).toBe("Enter an Australian mobile like 0412 345 678");
    }
  });
  it("allows empty only in the optional kind", () => {
    expect(optionalAuMobile.parse("")).toBe("");
    expect(optionalAuMobile.parse("  ")).toBe("");
    expect(optionalAuMobile.parse("0491 570 156")).toBe("+61491570156");
    expect(message(optionalAuMobile, "12345")).toBe(messages.auMobile);
  });
  it("gives the same answer when a stored number is checked again", () => {
    expect(auMobile.parse(auMobile.parse("0491 570 156"))).toBe("+61491570156");
  });
  it("shows a mobile as 0412 345 678 and leaves anything else alone", () => {
    for (const typed of [...accepted, "+61491570156"]) expect(formatAuMobile(typed), typed).toBe("0491 570 156");
    expect(formatAuMobile("+61412345678")).toBe("0412 345 678");
    expect(formatAuMobile("02 5550 1234")).toBe("02 5550 1234");
    expect(formatAuMobile(" +1 415 555 0100 ")).toBe("+1 415 555 0100");
    expect(formatAuMobile(null)).toBe("");
  });
});

describe("Australian phone", () => {
  it("accepts mobiles and landlines with an area code", () => {
    const cases: [string, string][] = [
      ["02 5550 1234", "+61255501234"],
      ["(02) 5550 1234", "+61255501234"],
      ["0255501234", "+61255501234"],
      ["+61 2 5550 1234", "+61255501234"],
      ["+61 (0)2 5550 1234", "+61255501234"],
      ["61 2 5550 1234", "+61255501234"],
      ["03 5550 1234", "+61355501234"],
      ["07-5550-1234", "+61755501234"],
      ["(08) 5550-1234", "+61855501234"],
      ["0491 570 156", "+61491570156"],
      ["+61 491 570 156", "+61491570156"],
    ];
    for (const [typed, stored] of cases) {
      expect(normaliseAuPhone(typed), typed).toBe(stored);
      expect(auPhone.parse(typed), typed).toBe(stored);
      expect(auPhone.parse(stored), stored).toBe(stored);
    }
  });
  it("accepts 13, 1300 and 1800 numbers as their digits", () => {
    expect(auPhone.parse("1300 975 707")).toBe("1300975707");
    expect(auPhone.parse("1800-160-401")).toBe("1800160401");
    expect(auPhone.parse("13 12 34")).toBe("131234");
  });
  it("rejects numbers without an area code, wrong lengths, other countries and words", () => {
    for (const typed of ["", "5550 1234", "02 5550 123", "02 5550 12345", "05 5550 1234", "06 5550 1234", "09 5550 1234", "01 5550 1234", "+1 415 555 0100", "+44 20 7946 0958", "1300 975 70", "1900 123 456", "13 12 3", "call me", "02 5550 1234 or 0491 570 156", "abc"])
      expect(message(auPhone, typed), typed).toBe("Enter an Australian phone number with its area code");
  });
  it("allows empty only in the optional kind", () => {
    expect(optionalAuPhone.parse(" ")).toBe("");
    expect(optionalAuPhone.parse("07 5550 1234")).toBe("+61755501234");
    expect(message(optionalAuPhone, "5550 1234")).toBe(messages.auPhone);
  });
  it("shows numbers the way people read them", () => {
    expect(formatAuPhone("+61491570156")).toBe("0491 570 156");
    expect(formatAuPhone("+61255501234")).toBe("02 5550 1234");
    expect(formatAuPhone("0755501234")).toBe("07 5550 1234");
    expect(formatAuPhone("1300975707")).toBe("1300 975 707");
    expect(formatAuPhone("1800160401")).toBe("1800 160 401");
    expect(formatAuPhone("131234")).toBe("13 12 34");
    // Numbers saved before they were checked are shown as they are.
    expect(formatAuPhone("+1 415 555 0100")).toBe("+1 415 555 0100");
    expect(formatAuPhone("call the office")).toBe("call the office");
    expect(formatAuPhone(undefined)).toBe("");
  });
  it("builds a link a phone can dial", () => {
    expect(telHref("0491 570 156")).toBe("tel:+61491570156");
    expect(telHref("(02) 5550 1234")).toBe("tel:+61255501234");
    expect(telHref("1300 975 707")).toBe("tel:1300975707");
    expect(telHref("+1 415 555 0100")).toBe("tel:+14155550100");
  });
});

describe("ABN", () => {
  it("accepts 11 digits that pass the official check, with or without spaces", () => {
    for (const ok of ["51 824 753 556", "51824753556", " 53 004 085 616 "]) {
      expect(isAbn(ok), ok).toBe(true);
      expect(abn.safeParse(ok).success, ok).toBe(true);
    }
    expect(abn.parse("51 824 753 556")).toBe("51824753556");
    expect(abn.parse(abn.parse("51 824 753 556"))).toBe("51824753556");
  });
  it("rejects a wrong check digit, a wrong length and letters", () => {
    for (const bad of ["", "12 345 678 901", "51 824 753 557", "5182475355", "518247535566", "51 824 753 55a", "00 000 000 000"]) expect(message(abn, bad), bad).toBe("Enter a valid 11 digit ABN");
  });
  it("allows empty only in the optional kind", () => {
    expect(optionalAbn.parse("")).toBe("");
    expect(message(optionalAbn, "12 345 678 901")).toBe(messages.abn);
  });
  it("prints an ABN in its usual groups", () => {
    expect(formatAbn("51824753556")).toBe("51 824 753 556");
    expect(formatAbn("51 824 753 556")).toBe("51 824 753 556");
    expect(formatAbn("not one")).toBe("not one");
  });
});

describe("postcode", () => {
  it("is four digits", () => {
    for (const ok of ["4000", "0800", " 2000 "]) expect(postcode.safeParse(ok).success, ok).toBe(true);
    for (const bad of ["", "400", "40000", "4OOO", "4 000"]) expect(message(postcode, bad), bad).toBe("Enter a 4 digit postcode");
    expect(optionalPostcode.safeParse("").success).toBe(true);
    expect(optionalPostcode.safeParse("12").success).toBe(false);
  });
});

describe("web links", () => {
  it("accepts full http and https links", () => {
    for (const ok of ["https://example.com", "http://example.com/a?b=1", "https://www.example.com.au/path/page.html#top"]) {
      expect(isWebUrl(ok), ok).toBe(true);
      expect(url().safeParse(ok).success, ok).toBe(true);
    }
  });
  it("rejects anything else", () => {
    for (const bad of ["", "example.com", "www.example.com", "ftp://example.com", "javascript:alert(1)", "mailto:name@example.com", "https://", "not a link"]) expect(message(url(), bad), bad).toBe("Enter a full web link starting with https://");
    expect(message(url(), `https://example.com/${"a".repeat(1000)}`)).toBe("That link is too long");
    expect(message(url("Paste the product's link"), "nope")).toBe("Paste the product's link");
  });
  it("allows empty only in the optional kind", () => {
    expect(optionalUrl().parse(" ")).toBe("");
    expect(message(optionalUrl(), "example.com")).toBe(messages.url);
  });
});

describe("money", () => {
  it("accepts dollars with or without cents and commas", () => {
    for (const ok of ["0", "45000", "45,000.50", "12.5", " 1450 "]) expect(money().safeParse(ok).success, ok).toBe(true);
  });
  it("rejects empty, words and negatives", () => {
    for (const bad of ["", "abc", "-5", "1.234", "12 dollars"]) expect(message(money(), bad), bad).toBe(messages.money);
    expect(message(money("Enter the total"), "")).toBe("Enter the total");
  });
  it("can insist on more than zero", () => {
    expect(money(undefined, { positive: true }).safeParse("0").success).toBe(false);
    expect(money(undefined, { positive: true }).safeParse("0.01").success).toBe(true);
  });
  it("allows empty only in the optional kind", () => {
    expect(optionalMoney().safeParse("").success).toBe(true);
    expect(optionalMoney().safeParse("2,500").success).toBe(true);
    expect(optionalMoney().safeParse("lots").success).toBe(false);
  });
});

describe("percent", () => {
  it("accepts numbers in range with up to two decimal places", () => {
    for (const ok of ["0", "25", "12.5", "99.99", "100"]) expect(percent().safeParse(ok).success, ok).toBe(true);
    for (const bad of ["", "-1", "100.01", "101", "12.345", "ten", "50%"]) expect(percent().safeParse(bad).success, bad).toBe(false);
  });
  it("keeps to the range it is given", () => {
    expect(percent({ max: 90 }).safeParse("91").success).toBe(false);
    expect(percent({ min: 1 }).safeParse("0.5").success).toBe(false);
    expect(message(percent({ max: 90 }), "95")).toBe("Enter a percentage between 0 and 90, like 25 or 12.5");
    expect(message(percent({ message: "Enter the deposit" }), "x")).toBe("Enter the deposit");
  });
  it("allows empty only in the optional kind", () => {
    expect(optionalPercent().safeParse("").success).toBe(true);
    expect(optionalPercent({ max: 90 }).safeParse("95").success).toBe(false);
  });
  it("turns a percentage into basis points", () => {
    expect(percentToBps("12.5")).toBe(1250);
  });
});

describe("the validators in the forms that use them", () => {
  it("a client's phone may be a landline or a mobile and is stored tidied", () => {
    const base = { name: "Alex Example", email: "Alex@Example.com", address: "", notes: "" };
    expect(clientSchema.parse({ ...base, phone: "(07) 5550 1234" })).toMatchObject({ email: "alex@example.com", phone: "+61755501234" });
    expect(clientSchema.parse({ ...base, phone: "" }).phone).toBe("");
    expect(clientSchema.safeParse({ ...base, phone: "+1 415 555 0100" }).error?.issues[0]).toMatchObject({ path: ["phone"], message: messages.auPhone });
  });
  it("a number that is sent texts must be a mobile", () => {
    const base = { name: "Alex Example", email: "alex@example.com" };
    expect(inviteSchema.parse({ ...base, phone: "0491 570 156" }).phone).toBe("+61491570156");
    expect(inviteSchema.parse({ ...base, phone: "" }).phone).toBe("");
    expect(inviteSchema.safeParse({ ...base, phone: "07 5550 1234" }).error?.issues[0]).toMatchObject({ path: ["phone"], message: messages.auMobile });
  });
  it("trade contacts and signatures check their email and phone", () => {
    expect(tradeSchema.safeParse({ name: "Sam Example", company: "", tradeType: "Builder", email: "sam@", phone: "123", notes: "" }).error?.issues.map((i) => i.path[0])).toEqual(["email", "phone"]);
    expect(signatureSchema.parse({ name: "Dana Example", title: "", phone: "0491570156", showLogo: true, extra: "" }).phone).toBe("+61491570156");
  });
  it("studio details check the ABN and phone", () => {
    const base = { legalName: "Example Interiors Pty Ltd", address: "1 Studio Lane, Brisbane QLD 4000", email: "", website: "", signatories: "Designer One" };
    expect(studioSectionSchema.parse({ ...base, abn: "51 824 753 556", phone: "1300 975 707" })).toMatchObject({ abn: "51824753556", phone: "1300975707" });
    expect(studioSectionSchema.safeParse({ ...base, abn: "12 345 678 901", phone: "" }).error?.issues[0]).toMatchObject({ path: ["abn"], message: messages.abn });
    expect(studioSectionSchema.safeParse({ ...base, abn: "", phone: "5550 1234" }).error?.issues[0]).toMatchObject({ path: ["phone"], message: messages.auPhone });
    expect(studioSectionSchema.safeParse({ ...base, abn: "", phone: "", email: "hello@example" }).error?.issues[0]).toMatchObject({ path: ["email"], message: messages.email });
  });
});

describe("mail address lists", () => {
  const compose = { threadId: null, draftId: null, projectId: null, kind: null, cc: "", bcc: "", subject: "Hello", body: "A message", signature: null, uploads: [], documentIds: [], attachSchedule: false, mode: "send", scheduledFor: null };
  it("accepts bare addresses and names with addresses, split by commas or semicolons", () => {
    expect(addressListError("")).toBeNull();
    expect(addressListError("alex@example.com")).toBeNull();
    expect(addressListError('Alex Example <alex@example.com>, "Example, Sam" <sam@example.com>; dana@example.com, ')).toBeNull();
  });
  it("names the address that is wrong", () => {
    expect(addressListError("alex@example.com, sam@example")).toBe("sam@example is not an email address like name@example.com");
    expect(addressListError("Alex Example")).toBe("Alex Example is not an email address like name@example.com");
    expect(addressListError("Sam <sam@>, alex@example.com")).toBe("Sam <sam@> is not an email address like name@example.com");
  });
  it("limits how many people one email goes to", () => {
    expect(addressListError(Array.from({ length: 51 }, (_, i) => `p${i}@example.com`).join(", "))).toBe("Send to at most 50 people at once");
  });
  it("checks To, Cc and Bcc in the compose form", () => {
    expect(composeSchema.safeParse({ ...compose, to: "alex@example.com" }).success).toBe(true);
    expect(composeSchema.safeParse({ ...compose, to: "" }).error?.issues[0]).toMatchObject({ path: ["to"], message: "Add at least one address" });
    expect(composeSchema.safeParse({ ...compose, to: "alex@example.com", cc: "nope" }).error?.issues[0]).toMatchObject({ path: ["cc"], message: "nope is not an email address like name@example.com" });
    expect(composeSchema.safeParse({ ...compose, to: "alex@example.com", bcc: "a@b" }).error?.issues[0]).toMatchObject({ path: ["bcc"] });
  });
});
