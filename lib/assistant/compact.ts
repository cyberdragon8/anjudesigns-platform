// What is kept of a conversation when it is saved for reopening. Pure, so it is unit tested.
// The words, the source cards, follow ups, suggested buttons and product cards are kept. Everything the tools
// read along the way is dropped, so a saved conversation stays small and holds no more than was shown.

const KEEP_PART = new Set(["text", "data-sources", "data-followups", "tool-suggestAction", "tool-searchProducts"]);
export const MAX_SAVED_MESSAGES = 30;

type Message = { role: string; parts: unknown[] } & Record<string, unknown>;

export function compactMessages<T extends Message>(messages: T[]): T[] {
  return messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-MAX_SAVED_MESSAGES)
    .map((m) => ({
      ...m,
      parts: m.parts.filter((p) => {
        const part = p as { type?: string; state?: string };
        if (!part.type || !KEEP_PART.has(part.type)) return false;
        return !part.type.startsWith("tool-") || part.state === "output-available";
      }),
    }));
}

/** The first question, shortened to fit a list. */
export function conversationTitle(messages: Message[]): string | null {
  const first = messages.find((m) => m.role === "user");
  const text = (first?.parts ?? [])
    .map((p) => {
      const part = p as { type?: string; text?: string };
      return part.type === "text" ? (part.text ?? "") : "";
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  return text.length > 80 ? `${text.slice(0, 77).trimEnd()}...` : text;
}
