import { describe, expect, it } from "vitest";
import { exampleCode, fromNameFor, inboxLine, replyMode, sampleSubject, setupState } from "@/lib/mail/setup";

describe("email setup", () => {
  it("chooses own domain only when an address on it is filled in", () => {
    expect(replyMode({ fromAddress: "", replyDomain: "" })).toBe("shared");
    expect(replyMode({ fromAddress: null, replyDomain: null })).toBe("shared");
    expect(replyMode({ fromAddress: "projects@studio.com.au", replyDomain: "" })).toBe("own");
    expect(replyMode({ replyDomain: "reply.studio.com.au" })).toBe("own");
  });

  it("names the sender the way mail is sent", () => {
    expect(fromNameFor("designer", "Harbour Interiors", "Dana Lee")).toBe("Dana at Harbour Interiors");
    expect(fromNameFor("studio", "Harbour Interiors", "Dana Lee")).toBe("Harbour Interiors");
    expect(inboxLine("Harbour Interiors", "projects@harbour.com.au")).toBe("Harbour Interiors <projects@harbour.com.au>");
  });

  it("shows an example code only for valid letters", () => {
    expect(exampleCode("sa", 1)).toBe("SA-0001");
    expect(exampleCode("HI", 42)).toBe("HI-0042");
    expect(exampleCode("", 1)).toBeNull();
    expect(exampleCode("TOOLONG", 1)).toBeNull();
    expect(sampleSubject("SA-0001")).toBe("Quote request for the Harbour Residence [SA-0001]");
    expect(sampleSubject(null)).toBe("Quote request for the Harbour Residence");
  });

  it("says what still needs setting up", () => {
    expect(setupState({ missingDetails: 0, replyDomain: null, sharedReplies: true })).toEqual({ sending: "ready", replies: "ready" });
    expect(setupState({ missingDetails: 2, replyDomain: null, sharedReplies: false })).toEqual({ sending: "needs-setup", replies: "not-set-up" });
    expect(setupState({ missingDetails: 0, replyDomain: "reply.studio.com.au", sharedReplies: false }).replies).toBe("ready");
  });
});
