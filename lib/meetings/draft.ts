import { z } from "zod";

// What AI drafts from a meeting, and how an accepted change is applied to the brief. Pure, so it can be tested
// without a database. Every part of the draft waits for the designer: a brief change or a task does nothing
// until it is accepted.

export const briefTargets = ["brief", "scope", "constraints", "room"] as const;
export type BriefTarget = (typeof briefTargets)[number];

export const briefTargetLabels: Record<BriefTarget, string> = {
  brief: "Design Brief",
  scope: "Scope of Work",
  constraints: "Constraints and Must Haves",
  room: "Room Notes",
};

const reviewStatus = z.enum(["pending", "accepted", "rejected"]);

export const meetingBriefChangeSchema = z.object({
  id: z.string(),
  target: z.enum(briefTargets),
  // The room the change is for, when the target is a room. Always the name of a room in the project.
  roomName: z.string().nullable(),
  // add: new words to append. replace: swap the words in `find` for `text`.
  mode: z.enum(["add", "replace"]),
  find: z.string(),
  text: z.string(),
  reason: z.string(),
  status: reviewStatus,
});
export type MeetingBriefChange = z.infer<typeof meetingBriefChangeSchema>;

export const meetingTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  owner: z.string(),
  // YYYY-MM-DD, or null when no date was mentioned.
  dueDate: z.string().nullable(),
  status: reviewStatus,
});
export type MeetingTask = z.infer<typeof meetingTaskSchema>;

export const meetingDraftSchema = z.object({
  summary: z.string(),
  decisions: z.array(z.string()),
  briefChanges: z.array(meetingBriefChangeSchema),
  tasks: z.array(meetingTaskSchema),
  questions: z.array(z.string()),
});
export type MeetingDraft = z.infer<typeof meetingDraftSchema>;

/** What the model returns, before it is cleaned up. Missing text is an empty string. */
export type RawMeetingDraft = {
  summary: string;
  decisions: string[];
  briefChanges: { target: string; roomName: string; mode: string; find: string; text: string; reason: string }[];
  tasks: { title: string; owner: string; dueDate: string }[];
  questions: string[];
};

const clip = (value: string | null | undefined, max: number) => (value ?? "").trim().slice(0, max);
const key = (value: string) => value.trim().toLowerCase();
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const lines = (list: string[], max: number, each: number) => {
  const seen = new Set<string>();
  return list.map((l) => clip(l, each)).filter((l) => l && !seen.has(key(l)) && seen.add(key(l))).slice(0, max);
};

/**
 * Cleans the model's answer into a draft. A change for a room that is not in the project becomes an addition to
 * the design brief that names the room, so nothing said in the meeting is lost. Dates that are not real dates
 * are dropped. Everything starts as pending.
 */
export function draftFromAi(raw: RawMeetingDraft, context: { rooms: string[] }): MeetingDraft {
  const rooms = new Map(context.rooms.map((name) => [key(name), name]));
  const briefChanges: MeetingBriefChange[] = [];
  for (const c of raw.briefChanges.slice(0, 40)) {
    const text = clip(c.text, 2000);
    const find = clip(c.find, 2000);
    let mode: "add" | "replace" = c.mode === "replace" && find ? "replace" : "add";
    if (mode === "add" && !text) continue;
    let target: BriefTarget = (briefTargets as readonly string[]).includes(c.target) ? (c.target as BriefTarget) : "brief";
    let roomName: string | null = null;
    let words = text;
    if (target === "room") {
      const match = rooms.get(key(c.roomName));
      if (match) roomName = match;
      else {
        target = "brief";
        mode = "add";
        if (!text) continue;
        words = clip(c.roomName, 80) ? `${clip(c.roomName, 80)}: ${text}` : text;
      }
    }
    briefChanges.push({ id: `b${briefChanges.length + 1}`, target, roomName, mode, find: mode === "replace" ? find : "", text: words, reason: clip(c.reason, 300), status: "pending" });
    if (briefChanges.length >= 20) break;
  }
  const tasks: MeetingTask[] = [];
  for (const t of raw.tasks.slice(0, 60)) {
    const title = clip(t.title, 200);
    if (title.length < 2) continue;
    tasks.push({ id: `t${tasks.length + 1}`, title, owner: clip(t.owner, 80), dueDate: isDate(t.dueDate.trim()) ? t.dueDate.trim() : null, status: "pending" });
    if (tasks.length >= 30) break;
  }
  return { summary: clip(raw.summary, 4000), decisions: lines(raw.decisions, 30, 400), briefChanges, tasks, questions: lines(raw.questions, 30, 400) };
}

const normalise = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Finds words in text even when the spacing or capitals differ, and says where they start and end.
function locate(text: string, find: string): { start: number; end: number } | null {
  const words = find.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const found = text.match(new RegExp(words.map(escapeRegex).join("\\s+"), "i"));
  return found && found.index != null ? { start: found.index, end: found.index + found[0].length } : null;
}

const tidy = (text: string) =>
  text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

export type AppliedChange = { next: string | null; applied: "replaced" | "added" | "unchanged" };

/**
 * The text after one change. A replacement swaps the first place the old words appear. If the old words are no
 * longer there (someone edited the brief since the meeting) the new words are added instead, so an accepted
 * change is never silently dropped. Additions go on a new line for the one item per line lists (scope and
 * constraints) and in a new paragraph otherwise, and are skipped when the text already says the same thing.
 */
export function applyBriefChange(current: string | null, change: Pick<MeetingBriefChange, "mode" | "find" | "text" | "target">, max = 10000): AppliedChange {
  const text = change.text.trim();
  const existing = current ?? "";
  if (change.mode === "replace" && change.find.trim()) {
    const at = locate(existing, change.find);
    if (at) {
      const next = tidy(`${existing.slice(0, at.start)}${text}${existing.slice(at.end)}`).slice(0, max);
      return next === existing.trim() ? { next: current, applied: "unchanged" } : { next: next || null, applied: "replaced" };
    }
  }
  if (!text) return { next: current, applied: "unchanged" };
  if (existing && normalise(existing).includes(normalise(text))) return { next: current, applied: "unchanged" };
  const joiner = change.target === "scope" || change.target === "constraints" ? "\n" : "\n\n";
  return { next: (existing.trim() ? `${existing.trim()}${joiner}${text}` : text).slice(0, max), applied: "added" };
}

/** The before and after the designer is shown for one change. */
export function previewBriefChange(current: string | null, change: Pick<MeetingBriefChange, "mode" | "find" | "text" | "target">) {
  const result = applyBriefChange(current, change);
  return { before: current?.trim() ?? "", after: result.next?.trim() ?? "", applied: result.applied };
}

/** Sets the status of one brief change or task in a draft, returning a new draft. Unknown ids change nothing. */
export function markDraftItem(draft: MeetingDraft, kind: "briefChanges" | "tasks", id: string, status: "pending" | "accepted" | "rejected"): MeetingDraft {
  return { ...draft, [kind]: draft[kind].map((item) => (item.id === id ? { ...item, status } : item)) };
}

export function addDaysTo(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The draft used when AI is mocked (tests and local work). Built from the notes themselves, so a test can see
 * its own words come back: lines starting with Decision, Task, Brief, Scope, Constraint or a room's name are
 * read as that, and lines ending in a question mark become questions.
 */
export function mockMeetingDraft(input: { text: string; rooms: string[]; heldOn: string; defaultOwner: string }): MeetingDraft {
  const raw: RawMeetingDraft = { summary: "", decisions: [], briefChanges: [], tasks: [], questions: [] };
  const rooms = new Map(input.rooms.map((name) => [key(name), name]));
  const plain: string[] = [];
  for (const line of input.text.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
    const labelled = line.match(/^([^:]{2,80}):\s*(.+)$/);
    const label = labelled ? key(labelled[1]) : "";
    const rest = labelled ? labelled[2].trim() : "";
    if (label === "decision" || label === "decided") raw.decisions.push(rest);
    else if (label === "task" || label === "action" || label === "todo") raw.tasks.push({ title: rest, owner: input.defaultOwner, dueDate: addDaysTo(input.heldOn, 7) });
    else if (label === "brief") raw.briefChanges.push({ target: "brief", roomName: "", mode: "add", find: "", text: rest, reason: "Said in the meeting." });
    else if (label === "scope") raw.briefChanges.push({ target: "scope", roomName: "", mode: "add", find: "", text: rest, reason: "Said in the meeting." });
    else if (label === "constraint" || label === "constraints") raw.briefChanges.push({ target: "constraints", roomName: "", mode: "add", find: "", text: rest, reason: "Said in the meeting." });
    else if (rooms.has(label)) raw.briefChanges.push({ target: "room", roomName: rooms.get(label)!, mode: "add", find: "", text: rest, reason: "Said about this room in the meeting." });
    else if (line.endsWith("?")) raw.questions.push(line);
    else plain.push(line);
  }
  if (!raw.briefChanges.length) raw.briefChanges.push({ target: "brief", roomName: "", mode: "add", find: "", text: "The clients would like the living areas to feel lighter and more open.", reason: "Said in the meeting." });
  if (!raw.tasks.length) raw.tasks.push({ title: "Send the meeting summary to the client", owner: input.defaultOwner, dueDate: addDaysTo(input.heldOn, 7) });
  if (!raw.questions.length) raw.questions.push("Is the existing rug staying?");
  raw.summary = plain.length ? `Talked through the project with the client. ${plain.slice(0, 2).join(" ")}`.slice(0, 600) : "Talked through the project with the client and agreed the next steps.";
  return draftFromAi(raw, { rooms: input.rooms });
}
