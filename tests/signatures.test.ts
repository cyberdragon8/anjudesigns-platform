import { describe, expect, it } from "vitest";
import { canonicalJson, describeDevice, documentHash, firstIp, groupedHash, isDrawnSignature, locksDocument, maskIp, requestState, signingExpiry, type SignedDocument } from "@/lib/signatures/document";
import { signSchema } from "@/lib/validation/signatures";

const proposal: SignedDocument = { kind: "proposal", title: "Living Room Refresh", sections: [{ heading: "Scope", body: "- New sofa\n- Lighting plan" }, { heading: "Fee", body: "A fixed design fee of $4,400 including GST." }] };

describe("document fingerprint", () => {
  it("is a 64 character SHA-256 hex string", () => {
    expect(documentHash(proposal)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is stable: the same document always gives the same fingerprint", () => {
    const copy = JSON.parse(JSON.stringify(proposal)) as SignedDocument;
    expect(documentHash(copy)).toBe(documentHash(proposal));
    expect(documentHash(proposal)).toBe(documentHash(proposal));
  });

  it("does not depend on the order fields were written in", () => {
    const reordered = { sections: proposal.kind === "proposal" ? proposal.sections.map((s) => ({ body: s.body, heading: s.heading })) : [], title: proposal.title, kind: "proposal" } as SignedDocument;
    expect(documentHash(reordered)).toBe(documentHash(proposal));
  });

  it("ignores Windows line endings but nothing else", () => {
    const crlf: SignedDocument = { ...proposal, sections: [{ heading: "Scope", body: "- New sofa\r\n- Lighting plan" }, proposal.kind === "proposal" ? proposal.sections[1] : { heading: "", body: "" }] } as SignedDocument;
    expect(documentHash(crlf)).toBe(documentHash(proposal));
  });

  it("changes when any word, price or order changes", () => {
    const base = documentHash(proposal);
    expect(documentHash({ ...proposal, title: "Living Room Refresh." } as SignedDocument)).not.toBe(base);
    if (proposal.kind !== "proposal") throw new Error();
    expect(documentHash({ ...proposal, sections: [...proposal.sections].reverse() })).not.toBe(base);
    const selections: SignedDocument = { kind: "presentation", title: "Final Selections", intro: null, rooms: [{ title: "Living", items: [{ name: "Sofa", product: "Three Seater", quantity: 1, priceCents: 450000, totalCents: 450000 }], totalCents: 450000 }], totalCents: 450000 };
    const repriced: SignedDocument = { ...selections, rooms: [{ ...selections.rooms[0], items: [{ ...selections.rooms[0].items[0], priceCents: 450100 }] }] } as SignedDocument;
    expect(documentHash(repriced)).not.toBe(documentHash(selections));
  });

  it("writes canonical JSON with sorted keys", () => {
    expect(canonicalJson({ b: 1, a: [2, { d: null, c: "x" }], skip: undefined })).toBe('{"a":[2,{"c":"x","d":null}],"b":1}');
  });

  it("groups the fingerprint in eights for reading", () => {
    expect(groupedHash("a".repeat(16))).toBe("aaaaaaaa aaaaaaaa");
  });
});

describe("IP masking", () => {
  it("hides the last part of an IPv4 address", () => {
    expect(maskIp("203.0.113.42")).toBe("203.0.113.x");
    expect(maskIp("::ffff:198.51.100.7")).toBe("198.51.100.x");
  });
  it("keeps only the first three groups of an IPv6 address", () => {
    expect(maskIp("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3:x:x");
    expect(maskIp("2001:db8::1")).toBe("2001:db8:x:x");
  });
  it("says when nothing was recorded", () => {
    expect(maskIp("unknown")).toBe("Not recorded");
    expect(maskIp("")).toBe("Not recorded");
    expect(maskIp(null)).toBe("Not recorded");
  });
  it("takes the first forwarded address", () => {
    expect(firstIp("203.0.113.42, 10.0.0.1")).toBe("203.0.113.42");
    expect(firstIp(null, "198.51.100.7")).toBe("198.51.100.7");
    expect(firstIp(null)).toBe("unknown");
  });
});

describe("signing rules", () => {
  it("describes the device in plain words", () => {
    expect(describeDevice("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("Safari on iPad");
    expect(describeDevice("")).toBe("Not recorded");
  });

  it("works out the state of a request", () => {
    const now = new Date("2026-12-18T00:00:00Z");
    expect(requestState({ status: "sent", expiresAt: new Date("2026-12-19T00:00:00Z") }, now)).toBe("sent");
    expect(requestState({ status: "sent", expiresAt: new Date("2026-12-17T00:00:00Z") }, now)).toBe("expired");
    expect(requestState({ status: "signed", expiresAt: new Date("2026-12-17T00:00:00Z") }, now)).toBe("signed");
    expect(locksDocument(["cancelled", "expired"])).toBe(false);
    expect(locksDocument(["declined", "sent"])).toBe(true);
    expect(locksDocument(["signed"])).toBe(true);
  });

  it("keeps the time to sign between 1 and 60 days", () => {
    const from = new Date("2026-12-18T00:00:00Z");
    expect(signingExpiry(14, from).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(signingExpiry(500, from).getTime() - from.getTime()).toBe(60 * 86_400_000);
  });

  it("needs a typed name and agreement, and accepts only a small PNG drawing", () => {
    expect(signSchema.safeParse({ typedName: "Alex Example", agreed: true, drawnSignature: "" }).success).toBe(true);
    expect(signSchema.safeParse({ typedName: "Alex Example", agreed: false, drawnSignature: "" }).success).toBe(false);
    expect(signSchema.safeParse({ typedName: " ", agreed: true, drawnSignature: "" }).success).toBe(false);
    expect(isDrawnSignature("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isDrawnSignature("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isDrawnSignature(`data:image/png;base64,${"A".repeat(200_001)}`)).toBe(false);
  });
});
