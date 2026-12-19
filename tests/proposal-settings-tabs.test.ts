import { describe, expect, it } from "vitest";
import { defaultProposalSettings } from "@/lib/proposals/defaults";
import { guidedStep, proposalTabHref, resolveProposalTab, setupBlocker } from "@/lib/proposals/settings-tabs";
import { setupSteps } from "@/lib/proposals/setup";

const none = setupSteps(defaultProposalSettings);
const studioDone = setupSteps({ ...defaultProposalSettings, studio: { ...defaultProposalSettings.studio, legalName: "Example Interiors Pty Ltd", address: "1 Studio Lane", signatories: ["Designer One"] } });
const all = setupSteps({ ...defaultProposalSettings, studio: { ...defaultProposalSettings.studio, legalName: "Example Interiors Pty Ltd", address: "1 Studio Lane", signatories: ["Designer One"] }, setup: { fees: true, payment: true, types: true, terms: true } });

describe("proposal settings tabs", () => {
  it("keeps the old section addresses and reads a few other names", () => {
    expect(resolveProposalTab("studio", none)).toBe("studio");
    expect(resolveProposalTab("payment", none)).toBe("payment");
    expect(resolveProposalTab("payments", none)).toBe("payment");
    expect(resolveProposalTab("Sending", none)).toBe("sending");
  });

  it("opens the first step still to do when no tab is asked for", () => {
    expect(resolveProposalTab(undefined, none)).toBe("studio");
    expect(resolveProposalTab("nonsense", studioDone)).toBe("fees");
    expect(resolveProposalTab(undefined, all)).toBe("studio");
  });

  it("guides a new studio through the steps in order", () => {
    expect(guidedStep("studio", none, false)).toEqual({ index: 1, total: 5, label: "Your Studio", back: null, next: proposalTabHref("fees", true) });
    expect(guidedStep("terms", studioDone, true)).toMatchObject({ index: 5, back: proposalTabHref("types", true), next: null });
    expect(guidedStep("fees", studioDone, false)).toBeNull();
    expect(guidedStep("fees", all, true)).toBeNull();
    expect(guidedStep("sending", none, false)).toBeNull();
  });

  it("names what stops proposals being sent", () => {
    expect(setupBlocker(none)).toEqual({ text: "Add your studio details to start sending proposals.", tab: "studio" });
    expect(setupBlocker(studioDone)).toBeNull();
  });
});
