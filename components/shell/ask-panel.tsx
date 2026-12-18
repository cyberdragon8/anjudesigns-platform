"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowRight, Sofa, Sparkles } from "lucide-react";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { parseMarkdown, type Inline } from "@/lib/ask/markdown";
import type { AskUIMessage } from "@/lib/ask/types";
import { cn } from "@/lib/utils";

// Ask AI inside the command palette: the conversation, the answer as it streams in, product cards and
// suggested buttons. The palette owns the text box and the mode switch, and passes the question in.

const working: Record<string, string> = {
  "tool-searchProducts": "Searching the catalogue",
  "tool-listProjects": "Reading your projects",
  "tool-getProject": "Reading the project",
  "tool-getRoom": "Reading the room",
  "tool-listSuppliers": "Reading your suppliers",
  "tool-searchHelp": "Reading the help articles",
};

/** The conversation and its controls. Kept for as long as the palette is open. */
export function useAsk() {
  const transport = useMemo(() => new DefaultChatTransport<AskUIMessage>({ api: "/api/ask" }), []);
  const chat = useChat<AskUIMessage>({ transport });
  const { sendMessage, setMessages, stop, clearError, status } = chat;
  const busy = status === "submitted" || status === "streaming";

  const ask = useCallback(
    (question: string) => {
      const text = question.replace(/\s+/g, " ").trim().slice(0, 1000);
      if (!text || busy) return false;
      void sendMessage({ text }, { body: { pathname: window.location.pathname } });
      return true;
    },
    [busy, sendMessage],
  );

  const reset = useCallback(() => {
    if (busy) void stop();
    clearError();
    setMessages([]);
  }, [busy, clearError, setMessages, stop]);

  return { ...chat, busy, ask, reset };
}

export type AskChat = ReturnType<typeof useAsk>;

// The route answers refusals as JSON with an error the person can read. Anything else gets a plain message.
function errorText(error: Error | undefined) {
  if (!error) return null;
  try {
    const parsed = JSON.parse(error.message) as { error?: unknown };
    if (typeof parsed.error === "string") return parsed.error;
  } catch {}
  return "Ask AI could not answer just now. Try again in a moment.";
}

function InlineText({ nodes, onNavigate }: { nodes: Inline[]; onNavigate: () => void }) {
  return (
    <>
      {nodes.map((node, i) =>
        node.type === "text" ? (
          <Fragment key={i}>{node.text}</Fragment>
        ) : node.type === "bold" ? (
          <strong key={i} className="font-semibold">
            <InlineText nodes={node.children} onNavigate={onNavigate} />
          </strong>
        ) : (
          <Link key={i} href={node.href} onClick={onNavigate} className="font-medium underline decoration-brand underline-offset-[3px] hover:decoration-2">
            <InlineText nodes={node.children} onNavigate={onNavigate} />
          </Link>
        ),
      )}
    </>
  );
}

/** An answer's words, with paragraphs, lists, bold and links. Built from React elements, never from HTML. */
export function AnswerText({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return (
    <div className="grid gap-3 text-[15px] leading-relaxed">
      {blocks.map((block, i) =>
        block.type === "list" ? (
          block.ordered ? (
            <ol key={i} className="grid list-decimal gap-1.5 pl-5 marker:text-muted-foreground">
              {block.items.map((item, j) => (
                <li key={j}>
                  <InlineText nodes={item} onNavigate={onNavigate} />
                </li>
              ))}
            </ol>
          ) : (
            <ul key={i} className="grid list-disc gap-1.5 pl-5 marker:text-muted-foreground">
              {block.items.map((item, j) => (
                <li key={j}>
                  <InlineText nodes={item} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          )
        ) : block.type === "heading" ? (
          <p key={i} className="font-semibold">
            <InlineText nodes={block.children} onNavigate={onNavigate} />
          </p>
        ) : (
          <p key={i}>
            <InlineText nodes={block.children} onNavigate={onNavigate} />
          </p>
        ),
      )}
    </div>
  );
}

type ProductOut = { id: string; name: string; supplier: string; price: string | null; image: string | null; href: string };

function ProductCards({ products, onNavigate }: { products: ProductOut[]; onNavigate: () => void }) {
  if (!products.length) return null;
  return (
    <ul aria-label="Products found" className="grid gap-2 sm:grid-cols-2">
      {products.slice(0, 6).map((p) => (
        <li key={p.id}>
          <Link href={p.href} onClick={onNavigate} className="flex min-h-16 items-center gap-3 rounded-xl bg-background p-2 pr-3 ring-1 ring-foreground/[0.07] transition-colors hover:bg-muted/60">
            {p.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
              <img src={p.image} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-12 shrink-0 rounded-lg bg-white object-contain p-1 ring-1 ring-foreground/[0.06]" />
            ) : (
              <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Sofa className="size-4 text-muted-foreground" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{p.name}</span>
              <span className="block truncate text-[13px] text-muted-foreground">{p.supplier}</span>
            </span>
            {p.price ? <span className="shrink-0 text-sm">{p.price}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function AssistantMessage({ message, live, onNavigate }: { message: AskUIMessage; live: boolean; onNavigate: () => void }) {
  const pending = live ? message.parts.find((p) => p.type in working && "state" in p && (p.state === "input-streaming" || p.state === "input-available")) : undefined;
  const actions: { label: string; href: string }[] = [];
  const blocks: ReactNode[] = [];
  message.parts.forEach((part, i) => {
    if (part.type === "text") {
      if (part.text.trim()) blocks.push(<AnswerText key={i} text={part.text} onNavigate={onNavigate} />);
    } else if (part.type === "tool-searchProducts" && part.state === "output-available" && "products" in part.output) {
      blocks.push(<ProductCards key={i} products={part.output.products} onNavigate={onNavigate} />);
    } else if (part.type === "tool-suggestAction" && part.state === "output-available") {
      const { label, href } = part.output;
      if (label && href && !actions.some((a) => a.href === href)) actions.push({ label, href });
    }
  });
  return (
    <div className="grid gap-3">
      {blocks}
      {pending ? <p className="text-sm text-muted-foreground">{working[pending.type]}</p> : null}
      {actions.length ? (
        <div className="flex flex-wrap gap-2">
          {actions.slice(0, 3).map((a) => (
            <Link key={a.href} href={a.href} onClick={onNavigate} className="inline-flex h-10 items-center gap-2 rounded-full bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-90 pointer-coarse:h-11">
              {a.label}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The conversation, or starter questions when nothing has been asked yet. */
export function AskConversation({ chat, starters, onNavigate }: { chat: AskChat; starters: string[]; onNavigate: () => void }) {
  const { messages, status, error, ask } = chat;
  const scroller = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);

  // Follow the answer as it streams in.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, status]);

  if (!messages.length) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Sparkles aria-hidden className="size-4 text-brand" strokeWidth={1.7} />
          Ask about your projects, products, suppliers or how to do something.
        </p>
        <h3 className="mb-2 mt-5 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Try Asking</h3>
        <ul aria-label="Suggested questions" className="grid gap-1.5">
          {starters.map((s) => (
            <li key={s}>
              <button type="button" onClick={() => ask(s)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-muted/60">
                <span className="min-w-0 flex-1">{s}</span>
                <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const thinking = status === "submitted" || (status === "streaming" && last?.role === "assistant" && !last.parts.some((p) => p.type === "text" && p.text.trim()) && !last.parts.some((p) => p.type in working));
  return (
    <div ref={scroller} role="log" aria-label="Ask AI conversation" aria-busy={chat.busy} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
      <div className="grid gap-6">
        {messages.map((m) =>
          m.role === "user" ? (
            <p key={m.id} className="ml-auto max-w-[85%] rounded-2xl bg-muted px-4 py-2.5 text-[15px] font-medium">
              {m.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ")}
            </p>
          ) : (
            <AssistantMessage key={m.id} message={m} live={chat.busy && m.id === last?.id} onNavigate={onNavigate} />
          ),
        )}
        {thinking ? <p className="text-sm text-muted-foreground">Thinking</p> : null}
        {error ? (
          <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {errorText(error)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Stop while an answer streams, New Question once there is a conversation, and the reminder that AI can be wrong. */
export function AskFooter({ chat, onNewQuestion }: { chat: AskChat; onNewQuestion: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-5 py-3">
      <p className="text-xs text-muted-foreground">Answers come from your studio&apos;s own data. AI can make mistakes, so check before you rely on it.</p>
      <div className={cn("flex gap-2", !chat.messages.length && "hidden")}>
        {chat.busy ? (
          <Button type="button" variant="outline" size="sm" onClick={() => void chat.stop()} className="pointer-coarse:h-11">
            Stop
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={onNewQuestion} className="pointer-coarse:h-11">
            New Question
          </Button>
        )}
      </div>
    </div>
  );
}
