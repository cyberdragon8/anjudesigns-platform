import { describe, expect, it } from "vitest";
import { enquiryNoticeRecipients } from "@/lib/leads/enquiry-recipients";

describe("enquiryNoticeRecipients", () => {
  const admins = [{ name: "Anju Example", email: "anju@example.com" }];

  it("is just the studio admins when no extra addresses are set", () => {
    expect(enquiryNoticeRecipients(admins, undefined)).toEqual(admins);
    expect(enquiryNoticeRecipients(admins, "")).toEqual(admins);
  });

  it("adds extra addresses with a greeting name taken from the address", () => {
    expect(enquiryNoticeRecipients(admins, "rebecca@example.com")).toEqual([...admins, { name: "Rebecca", email: "rebecca@example.com" }]);
    expect(enquiryNoticeRecipients([], " jo.smith@example.com , sam+web@example.com")).toEqual([
      { name: "Jo", email: "jo.smith@example.com" },
      { name: "Sam", email: "sam+web@example.com" },
    ]);
  });

  it("emails each address once, whatever its capitals, and skips anything that is not an address", () => {
    expect(enquiryNoticeRecipients(admins, "ANJU@example.com, not-an-address, ,rebecca@example.com,Rebecca@Example.com")).toEqual([...admins, { name: "Rebecca", email: "rebecca@example.com" }]);
  });
});
