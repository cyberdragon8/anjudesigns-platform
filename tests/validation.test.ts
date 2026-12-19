import { describe, expect, it } from "vitest";
import { signInCodeSchema, signInEmailSchema } from "@/lib/validation/auth";
import { brandingSchema } from "@/lib/validation/branding";
import { supportRequestSchema } from "@/lib/validation/support";

describe("sign in validation", () => {
  it("rejects empty and malformed emails with a clear message", () => {
    expect(signInEmailSchema.safeParse({ email: "" }).error?.issues[0].message).toBe("Enter an email address like name@example.com");
    expect(signInEmailSchema.safeParse({ email: "nope" }).success).toBe(false);
  });
  it("trims a valid email", () => {
    expect(signInEmailSchema.parse({ email: "  a@b.co " }).email).toBe("a@b.co");
  });
  it("accepts only 6 digit codes", () => {
    expect(signInCodeSchema.safeParse({ code: "123456" }).success).toBe(true);
    expect(signInCodeSchema.safeParse({ code: "12345" }).success).toBe(false);
    expect(signInCodeSchema.safeParse({ code: "12345a" }).success).toBe(false);
  });
});

describe("branding validation", () => {
  it("accepts hex colours only", () => {
    expect(brandingSchema.safeParse({ primaryColor: "#1a1714", accentColor: "#C4453F" }).success).toBe(true);
    expect(brandingSchema.safeParse({ primaryColor: "red", accentColor: "#fff" }).success).toBe(false);
  });
});

describe("support validation", () => {
  it("requires a topic, subject and a useful message", () => {
    const r = supportRequestSchema.safeParse({ topic: "", subject: "Hi", message: "short" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual(["message", "subject", "topic"]);
  });
  it("accepts a complete request", () => {
    expect(
      supportRequestSchema.safeParse({ topic: "problem", subject: "Cannot open page", message: "The branding page shows an error when I save." }).success,
    ).toBe(true);
  });
});
