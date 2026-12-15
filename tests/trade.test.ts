import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/crypto/secret-box";
import { marginAtRetail, tradeCost, type PricingRule } from "@/lib/pricing/trade";

const rules: PricingRule[] = [
  { matchType: "category", matchValue: "Lighting", discountBps: 2500 },
  { matchType: "brand", matchValue: "Coco Republic", discountBps: 4000 },
];
const base = { retailCents: 200_000, tradeCents: null, brand: null, category: null, supplierDiscountBps: 1000, rules };

describe("tradeCost", () => {
  it("uses the supplier discount when nothing more specific applies (10% off)", () => {
    expect(tradeCost(base)).toEqual({ costCents: 180_000, basis: "supplier_discount", discountBps: 1000 });
  });
  it("prefers a category rule to the supplier discount", () => {
    expect(tradeCost({ ...base, category: "lighting" })).toEqual({ costCents: 150_000, basis: "category_rule", discountBps: 2500 });
  });
  it("prefers a brand rule to a category rule (40% off)", () => {
    expect(tradeCost({ ...base, category: "Lighting", brand: " coco republic " })).toEqual({ costCents: 120_000, basis: "brand_rule", discountBps: 4000 });
  });
  it("lets an explicit trade price win over every rule", () => {
    expect(tradeCost({ ...base, brand: "Coco Republic", tradeCents: 99_900 })).toMatchObject({ costCents: 99_900, basis: "trade_price", discountBps: 5005 });
  });
  it("falls back to retail when there is no discount, and to nothing when there is no price", () => {
    expect(tradeCost({ ...base, supplierDiscountBps: 0 })).toEqual({ costCents: 200_000, basis: "retail", discountBps: 0 });
    expect(tradeCost({ ...base, retailCents: null })).toEqual({ costCents: null, basis: "none", discountBps: 0 });
  });
  it("rounds to whole cents", () => {
    expect(tradeCost({ ...base, retailCents: 3333, supplierDiscountBps: 3333 }).costCents).toBe(2222);
  });
});

describe("marginAtRetail", () => {
  it("gives the margin in cents and basis points", () => {
    expect(marginAtRetail(200_000, 120_000)).toEqual({ marginCents: 80_000, marginBps: 4000 });
    expect(marginAtRetail(null, 100)).toBeNull();
  });
});

describe("secret box", () => {
  beforeAll(() => {
    process.env.CREDENTIALS_KEY = randomBytes(32).toString("base64");
  });
  it("round trips and never stores the plain text", () => {
    const boxed = encryptSecret("trade-portal-password");
    expect(boxed).not.toContain("trade-portal-password");
    expect(decryptSecret(boxed)).toBe("trade-portal-password");
    expect(encryptSecret("trade-portal-password")).not.toBe(boxed);
  });
  it("rejects tampered values", () => {
    const parts = encryptSecret("secret").split(".");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });
});
