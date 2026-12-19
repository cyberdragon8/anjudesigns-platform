// The four steps that take one room from ideas to a picture the client can see: inspiration, schemes, choosing the
// products, then a render. Pure, so each step's state can be tested without a database.

export type RoomJourneyFacts = {
  projectId: string;
  roomId: string;
  roomName: string;
  /** Inspiration filed under this room, or under the whole project. */
  inspiration: number;
  /** Schemes proposed for the room, being made, ready or chosen. */
  schemes: number;
  schemeChosen: boolean;
  /** Items in the room with a product chosen. */
  selected: number;
  /** Finished renders of the room's chosen products. */
  renders: number;
};

/** `href` is where the step's action happens; `pageHref` is the room's own page for the step, open at any time. */
export type RoomJourneyStep = { key: "inspiration" | "schemes" | "choose" | "render"; label: string; done: boolean; action: string; href: string; pageHref: string };

export type RoomJourney = { roomId: string; roomName: string; steps: RoomJourneyStep[]; next: RoomJourneyStep | null };

export function roomJourney(f: RoomJourneyFacts): RoomJourney {
  const base = `/projects/${f.projectId}`;
  const chosen = f.schemeChosen || f.selected > 0;
  const steps: RoomJourneyStep[] = [
    { key: "inspiration", label: "Inspiration", done: f.inspiration > 0, action: "Add Inspiration", href: `${base}/inspiration?room=${f.roomId}`, pageHref: `${base}/inspiration?room=${f.roomId}` },
    { key: "schemes", label: "Schemes", done: f.schemes > 0 || chosen, action: `Propose Schemes for ${f.roomName}`, href: `${base}/rooms/${f.roomId}/schemes`, pageHref: `${base}/rooms/${f.roomId}/schemes` },
    { key: "choose", label: "Choose", done: chosen, action: f.schemes > 0 ? "Choose a Scheme" : "Choose Products", href: f.schemes > 0 ? `${base}/rooms/${f.roomId}/schemes` : `${base}/schedule`, pageHref: `${base}/schedule#room-${f.roomId}` },
    { key: "render", label: "Render", done: f.renders > 0, action: "Make a Render", href: `${base}/renders?room=${f.roomId}`, pageHref: `${base}/renders?room=${f.roomId}` },
  ];
  return { roomId: f.roomId, roomName: f.roomName, steps, next: steps.find((s) => !s.done) ?? null };
}
