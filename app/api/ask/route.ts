import { convertToModelMessages, createUIMessageStreamResponse, isStepCount, safeValidateUIMessages, streamText, toUIMessageStream } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { askInstructions } from "@/lib/ask/prompt";
import { mockAskStream } from "@/lib/ask/mock";
import { askTools } from "@/lib/ask/tools";
import type { AskUIMessage } from "@/lib/ask/types";
import { aiMocked, models } from "@/lib/ai/models";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { audit } from "@/lib/db/audit";
import { ASK_ACTION } from "@/lib/reports/ai";
import { allowRequest } from "@/lib/security/rate-limit";
import { todayInBrisbane } from "@/lib/selection/lead-time";

// Ask AI, from the command palette. Studio users ask questions about their projects, catalogue, suppliers and
// how the app works, and the answer streams back. The assistant only reads, through tools limited to the
// person's studio, and never sees trade cost or margin unless the person may.

export const maxDuration = 60;

// Questions a person may ask in an hour.
const QUESTIONS_PER_HOUR = 30;
// How much of a conversation is sent back to the model. Older turns are dropped.
const KEEP_MESSAGES = 16;
const MAX_QUESTION = 1000;

const body = z.object({
  messages: z.array(z.unknown()).min(1).max(60),
  pathname: z.string().max(300).optional(),
});

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

const textOf = (m: AskUIMessage) =>
  m.parts
    .flatMap((p) => (p.type === "text" ? [p.text] : []))
    .join(" ")
    .trim();

export async function POST(request: Request) {
  const ctx = await getContext();
  if (!ctx) return fail(401, "Sign in to use Ask AI.");
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  // Clients never get Ask AI. Studio users need projects or the catalogue.
  if (ctx.role === "client" || !(can(actor, "projects.manage") || can(actor, "suppliers.manage"))) return fail(403, "Ask AI is for the studio team.");

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "That request could not be read.");
  const validated = await safeValidateUIMessages<AskUIMessage>({ messages: parsed.data.messages });
  if (!validated.success) return fail(400, "That conversation could not be read.");

  // People only ever send text. Anything else they send is dropped, and the answers given earlier are kept.
  const messages = validated.data
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => (m.role === "user" ? { ...m, parts: m.parts.filter((p) => p.type === "text") } : m))
    .slice(-KEEP_MESSAGES);
  const last = messages.at(-1);
  const question = last?.role === "user" ? textOf(last) : "";
  if (!question) return fail(400, "Type a question first.");
  if (question.length > MAX_QUESTION) return fail(400, `Questions can be up to ${MAX_QUESTION} characters.`);

  if (!(await allowRequest(`ask:${ctx.user.id}`, QUESTIONS_PER_HOUR, 60 * 60))) {
    return fail(429, "You have asked a lot of questions in the last hour. Try again a little later.");
  }

  // Counted for the AI Usage report: who asked, and when. The question itself is not kept.
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: ASK_ACTION }).catch((error) => console.error("Counting an Ask AI question failed", error));

  if (aiMocked()) {
    return createUIMessageStreamResponse({ stream: mockAskStream(question, ctx.role, { delayMs: 20, signal: request.signal }) });
  }

  const pathname = parsed.data.pathname?.startsWith("/") ? parsed.data.pathname.split(/[?#]/)[0] : null;
  const projectId = pathname?.match(/^\/projects\/([0-9a-f-]{36})(\/|$)/)?.[1] ?? null;
  const tools = askTools(ctx);

  const result = streamText({
    model: models.writing,
    instructions: askInstructions({
      studioName: ctx.studio.name,
      userName: ctx.user.name,
      today: todayInBrisbane(),
      canSeeCosts: can(actor, "projects.view_costs"),
      projectId,
      pathname,
    }),
    messages: await convertToModelMessages(messages, { tools, ignoreIncompleteToolCalls: true }),
    tools,
    stopWhen: isStepCount(6),
    maxOutputTokens: 1200,
    abortSignal: request.signal,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      tools,
      sendReasoning: false,
      originalMessages: messages,
      onError: (error) => {
        console.error("Ask AI failed", error instanceof Error ? error.message : error);
        return "Ask AI could not answer just now. Try again in a moment.";
      },
    }),
  });
}
