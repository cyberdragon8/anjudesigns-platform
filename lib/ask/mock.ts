import { createUIMessageStream } from "ai";
import { articlesFor, helpArticles } from "@/content/help/registry";
import type { StudioRole } from "@/lib/auth/permissions";
import type { KnowledgeHit } from "@/lib/knowledge/types";
import { sourcesOf } from "./records";
import { hrefs, matchHelp } from "./shape";
import type { AskUIMessage } from "./types";

// The assistant when AI is switched off for tests and local work (AI_MOCK=1). Retrieval reads only the help
// registry and the answer is always the same words, with a link to a help article every studio has, so browser
// tests can follow it. No network call, no database.

export const MOCK_HELP = { slug: "search", title: "Search and Quick Actions" } as const;
export const MOCK_FOLLOW_UPS = ["What is due this week?", "Which emails need a reply?", "How do I add a supplier?"];

/** What retrieval finds when AI is off: the Search help article first, then help articles that match. */
export function mockRetrieve(question: string, role: StudioRole): KnowledgeHit[] {
  const list = articlesFor(role);
  const first = helpArticles.find((a) => a.slug === MOCK_HELP.slug)!;
  const matched = matchHelp(list, question, 3).filter((a) => a.slug !== first.slug);
  return [first, ...matched].map((a) => ({
    id: `help:${a.slug}:0`,
    sourceType: "help",
    sourceId: a.slug,
    projectId: null,
    projectName: null,
    visibility: a.audience === "studio" ? "team" : "client",
    title: a.title,
    url: hrefs.help(a.slug),
    text: a.summary,
  }));
}

/** The canned answer, in the pieces it is streamed in. */
export function mockAnswerChunks(question: string): string[] {
  const asked = question.replace(/\s+/g, " ").replace(/[*[\]]/g, "").trim().slice(0, 200);
  const text = [
    "This is a sample answer, because AI is switched off here.",
    "",
    `You asked: **${asked}**`,
    "",
    "- Answers come from your studio's own projects, emails, tasks, suppliers and help.",
    "- Every record the answer uses is linked, and shown as a source card below.",
    "",
    `Read [${MOCK_HELP.title}](${hrefs.help(MOCK_HELP.slug)}) to learn more.`,
  ].join("\n");
  // Word by word, so the answer is seen to stream in.
  return text.match(/\S+\s*|\s+/g) ?? [text];
}

/** The canned answer as the same stream the real assistant sends: sources, the words, a suggested button, then follow ups. */
export function mockAskStream(question: string, role: StudioRole, opts: { delayMs?: number; signal?: AbortSignal; messageId?: string } = {}) {
  const delay = opts.delayMs ?? 0;
  return createUIMessageStream<AskUIMessage>({
    execute: async ({ writer }) => {
      writer.write({ type: "start", messageId: opts.messageId });
      writer.write({ type: "data-sources", id: "sources", data: sourcesOf(mockRetrieve(question, role)) });
      writer.write({ type: "start-step" });
      writer.write({ type: "text-start", id: "mock-text" });
      for (const delta of mockAnswerChunks(question)) {
        if (opts.signal?.aborted) break;
        writer.write({ type: "text-delta", id: "mock-text", delta });
        if (delay) await new Promise((r) => setTimeout(r, delay));
      }
      writer.write({ type: "text-end", id: "mock-text" });
      const action = { kind: "help" as const, label: "Open Search Help", href: hrefs.help(MOCK_HELP.slug) };
      writer.write({ type: "tool-input-available", toolCallId: "mock-action", toolName: "suggestAction", input: action });
      writer.write({ type: "tool-output-available", toolCallId: "mock-action", output: action });
      writer.write({ type: "finish-step" });
      writer.write({ type: "data-followups", id: "followups", data: MOCK_FOLLOW_UPS });
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });
}
