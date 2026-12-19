import { describe, expect, it } from "vitest";
import { roomJourney, type RoomJourneyFacts } from "@/lib/projects/room-journey";

// One room's way from ideas to a render: inspiration, schemes, choose, render.

const facts = (extra: Partial<RoomJourneyFacts> = {}): RoomJourneyFacts => ({ projectId: "p1", roomId: "r1", roomName: "Lounge", inspiration: 0, schemes: 0, schemeChosen: false, selected: 0, renders: 0, ...extra });

describe("room journey", () => {
  it("starts with inspiration, which the whole project's pictures also count towards", () => {
    const j = roomJourney(facts());
    expect(j.steps.map((s) => s.label)).toEqual(["Inspiration", "Schemes", "Choose", "Render"]);
    expect(j.next).toMatchObject({ key: "inspiration", action: "Add Inspiration", href: "/projects/p1/inspiration?room=r1" });
  });

  it("then asks for schemes for the room by name", () => {
    expect(roomJourney(facts({ inspiration: 2 })).next).toMatchObject({ key: "schemes", action: "Propose Schemes for Lounge", href: "/projects/p1/rooms/r1/schemes" });
  });

  it("then asks to choose one, or to choose products when there are no schemes", () => {
    expect(roomJourney(facts({ inspiration: 2, schemes: 3 })).next).toMatchObject({ key: "choose", action: "Choose a Scheme" });
    // Products chosen by hand count as chosen, and as past the schemes step.
    const byHand = roomJourney(facts({ inspiration: 1, selected: 4 }));
    expect(byHand.steps.filter((s) => s.done).map((s) => s.key)).toEqual(["inspiration", "schemes", "choose"]);
    expect(byHand.next).toMatchObject({ key: "render", action: "Make a Render", href: "/projects/p1/renders?room=r1" });
  });

  it("is finished once there is a render", () => {
    expect(roomJourney(facts({ inspiration: 1, schemes: 3, schemeChosen: true, selected: 5, renders: 1 })).next).toBeNull();
  });
});
