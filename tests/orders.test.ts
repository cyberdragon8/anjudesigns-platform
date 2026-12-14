import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { nextPoNumber, orderTotal, replyAddress, standardDraft, stripQuotedReply, tokenFromAddress, type DraftLine } from "@/lib/orders/compose";
import { verifyWebhook } from "@/lib/orders/webhook";

const lines: DraftLine[] = [
  { roomName: "Living Room", itemName: "Sofa", productName: "Alba Sofa, 3 Seater", sku: "AL-3", quantity: 1, unitCostCents: 330_000 },
  { roomName: "Living Room", itemName: "Armchair", productName: "Tate Chair", sku: null, quantity: 2, unitCostCents: 120_050 },
];
const base = { studioName: "Anju Designs", supplierName: "Maker and Co", contactName: "Jordan Lee", projectName: "Paddington Terrace", accountNumber: "T-1042", senderName: "Anju", lines };

describe("supplier request wording", () => {
  it("asks about stock without quoting our prices", () => {
    const draft = standardDraft({ ...base, kind: "availability", poNumber: null });
    expect(draft.subject).toBe("Stock Check: Paddington Terrace (Anju Designs)");
    expect(draft.body).toContain("Hi Jordan,");
    expect(draft.body).toContain("1. Alba Sofa, 3 Seater (code AL-3), quantity 1\n2. Tate Chair, quantity 2");
    expect(draft.body).toContain("Our trade account number is T-1042.");
    expect(draft.body).not.toContain("$");
  });
  it("places an order with the purchase order number and agreed prices", () => {
    const draft = standardDraft({ ...base, kind: "order", poNumber: "PO-2027-0003", contactName: null, accountNumber: null });
    expect(draft.subject).toBe("Purchase Order PO-2027-0003: Paddington Terrace (Anju Designs)");
    expect(draft.body).toContain("Hi Maker and Co team,");
    expect(draft.body).toContain("quantity 2, $1,200.50 each");
    expect(draft.body).not.toContain("account number");
  });
  it("never mentions the client, retail prices or margin", () => {
    const text = JSON.stringify(standardDraft({ ...base, kind: "order", poNumber: "PO-1" }));
    for (const word of ["margin", "retail", "client"]) expect(text.toLowerCase()).not.toContain(word);
  });
});

describe("purchase order helpers", () => {
  it("numbers purchase orders in sequence within a year", () => {
    expect(nextPoNumber([], 2027)).toBe("PO-2027-0001");
    expect(nextPoNumber(["PO-2027-0001", "PO-2027-0007", "PO-2026-0090", null], 2027)).toBe("PO-2027-0008");
  });
  it("totals an order in cents", () => {
    expect(orderTotal(lines)).toBe(570_100);
    expect(orderTotal([{ quantity: 3, unitCostCents: null }])).toBe(0);
  });
});

describe("reply addresses", () => {
  const token = "abcdefghijklmnopqrstuvwx";
  it("tags the reply address when inbound mail is set up, and falls back to the designer otherwise", () => {
    expect(replyAddress(token, "mail.anjustudio.com.au", "anju@example.com")).toBe(`orders+${token}@mail.anjustudio.com.au`);
    expect(replyAddress(token, undefined, "anju@example.com")).toBe("anju@example.com");
  });
  it("finds the request token in an address and ignores anything else", () => {
    expect(tokenFromAddress(`Orders <orders+${token.toUpperCase()}@mail.anjustudio.com.au>`)).toBe(token);
    for (const bad of ["orders@mail.example", "orders+short@mail.example", "sales+abcdefghijklmnopqrstuvwx@mail.example", `orders+${token}!@x`]) expect(tokenFromAddress(bad), bad).toBeNull();
  });
  it("keeps what the supplier wrote and drops the quoted message", () => {
    expect(stripQuotedReply("Hi Anju,\r\n\r\nAll in stock, 3 weeks.\r\n\r\nOn Mon, 4 Jan 2027 at 9:12 am, Anju <a@b.co> wrote:\r\n> Hi Jordan,\r\n> Could you confirm")).toBe("Hi Anju,\n\nAll in stock, 3 weeks.");
    expect(stripQuotedReply("Yes.\n> quoted\nThanks")).toBe("Yes.\nThanks");
  });
});

describe("webhook signatures", () => {
  const secretBytes = Buffer.from("a-test-signing-secret-of-32-bytes!");
  const secret = `whsec_${secretBytes.toString("base64")}`;
  const now = 1_800_000_000_000;
  const timestamp = String(now / 1000);
  const body = JSON.stringify({ type: "email.received", data: { subject: "Re: Stock Check" } });
  const sign = (content: string) => `v1,${createHmac("sha256", secretBytes).update(content).digest("base64")}`;
  const good = { secret, id: "msg_1", timestamp, signature: sign(`msg_1.${timestamp}.${body}`), body, now };

  it("accepts a correctly signed request, including when several signatures are listed", () => {
    expect(verifyWebhook(good)).toBe(true);
    expect(verifyWebhook({ ...good, signature: `v1,AAAA ${good.signature}` })).toBe(true);
  });
  it("rejects a changed body, a wrong secret, a missing header or a stale timestamp", () => {
    expect(verifyWebhook({ ...good, body: body.replace("Stock", "Stolen") })).toBe(false);
    expect(verifyWebhook({ ...good, secret: `whsec_${Buffer.from("another-secret").toString("base64")}` })).toBe(false);
    expect(verifyWebhook({ ...good, signature: null })).toBe(false);
    expect(verifyWebhook({ ...good, id: null })).toBe(false);
    expect(verifyWebhook({ ...good, now: now + 6 * 60 * 1000 })).toBe(false);
    expect(verifyWebhook({ ...good, secret: "" })).toBe(false);
  });
});
