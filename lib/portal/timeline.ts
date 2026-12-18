// The project's stage as a client sees it: seven plain steps with a short line on what each means.
// Pure, so it can be tested and used on the server or in the browser.

export type ClientStage = "brief" | "concept" | "selection" | "presentation" | "approved" | "ordering" | "complete";

export const clientStages: readonly { value: ClientStage; label: string; text: string }[] = [
  { value: "brief", label: "Brief", text: "Getting to know your home, how you live in it and what you would love." },
  { value: "concept", label: "Concept", text: "Shaping the look and feel, with moodboards and first ideas." },
  { value: "selection", label: "Selection", text: "Choosing the furniture, lighting and finishes for each room." },
  { value: "presentation", label: "Presentation", text: "The design is ready for you to look through and tell us what you think." },
  { value: "approved", label: "Approved", text: "You have approved the design. Next, everything is ordered for you." },
  { value: "ordering", label: "Ordering", text: "Your pieces are ordered and on their way." },
  { value: "complete", label: "Complete", text: "Everything is in place. Enjoy your new space." },
];

export type TimelineStep = { value: ClientStage; label: string; text: string; state: "done" | "current" | "upcoming" };

export type Timeline = { steps: TimelineStep[]; current: TimelineStep; position: number; total: number; progressText: string };

/** Maps a project stage to the client's timeline. An unknown stage is shown as the first step. */
export function clientTimeline(stage: string | null | undefined): Timeline {
  const found = clientStages.findIndex((s) => s.value === stage);
  const index = found < 0 ? 0 : found;
  const steps = clientStages.map((s, i): TimelineStep => ({ ...s, state: i < index ? "done" : i === index ? "current" : "upcoming" }));
  const total = steps.length;
  return { steps, current: steps[index], position: index + 1, total, progressText: `Step ${index + 1} of ${total}` };
}
