import { createUIMessageStream } from "ai";
import { articlesFor } from "@/content/help/registry";
import type { StudioRole } from "@/lib/auth/permissions";
import { hrefs, matchHelp } from "./shape";
import type { AskUIMessage } from "./types";

// The answer Ask AI gives when AI is switched off for tests and local work (AI_MOCK=1). Always the same words,
// with a link to a help article every studio has, so browser tests can follow it. No network call, no database.

export const MOCK_HELP = { slug: "search", title: "Search and Quick Actions" } as const;

/** The canned answer, in the pieces it is streamed in. */
export function mockAnswerChunks(question: string): string[] {
  const asked = question.replace(/\s+/g, " ").replace(/[*[\]]/g, "").trim().slice(0, 200);
  const text = [
    "This is a sample answer, because AI is switched off here.",
    "",
    `You asked: **${asked}**`,
    "",
    "- Answers come from your studio's own projects, rooms, catalogue and suppliers.",
    "- Projects, rooms, products, suppliers and help articles are linked so you can open them.",
    "",
    `Read [${MOCK_HELP.title}](${hrefs.help(MOCK_HELP.slug)}) to learn more.`,
  ].join("\n");
  // Word by word, so the answer is seen to stream in.
  return text.match(/\S+\s*|\s+/g) ?? [text];
}

/** The canned answer as the same stream the real assistant sends: a help lookup, the words, then one suggested button. */
export function mockAskStream(question: string, role: StudioRole, opts: { delayMs?: number; signal?: AbortSignal } = {}) {
  const delay = opts.delayMs ?? 0;
  return createUIMessageStream<AskUIMessage>({
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      writer.write({ type: "start-step" });
      const articles = matchHelp(articlesFor(role), question, 3).map((a) => ({ slug: a.slug, title: a.title, summary: a.summary, href: hrefs.help(a.slug) }));
      writer.write({ type: "tool-input-available", toolCallId: "mock-help", toolName: "searchHelp", input: { query: question } });
      writer.write({ type: "tool-output-available", toolCallId: "mock-help", output: { articles, topArticleText: null } });
      writer.write({ type: "finish-step" });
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
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });
}
