// A small reader for the formatting Ask AI answers use: paragraphs, bullet and numbered lists, bold and links.
// It never produces HTML. The palette turns the pieces into React elements, so nothing in an answer can run
// as markup. Only links inside the app are kept as links. Anything else shows as its plain words.

export type Inline = { type: "text"; text: string } | { type: "bold"; children: Inline[] } | { type: "link"; href: string; children: Inline[] };
export type Block = { type: "paragraph"; children: Inline[] } | { type: "heading"; children: Inline[] } | { type: "list"; ordered: boolean; items: Inline[][] };

/** True for a path inside the app, such as /projects/abc. Never another site, a protocol or a protocol relative address. */
export function isAppHref(href: string): boolean {
  return /^\/(?![/\\])[^\s<>"'`]*$/.test(href) && !/^\/[^?#]*:/.test(href);
}

// Bold is **text**. Links are [label](/path). Single asterisks and underscores are left as they are.
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const push = (t: string) => {
    if (!t) return;
    const last = out.at(-1);
    if (last?.type === "text") last.text += t;
    else out.push({ type: "text", text: t });
  };
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("**", i)) {
      const end = text.indexOf("**", i + 2);
      if (end > i + 2) {
        out.push({ type: "bold", children: parseInline(text.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (text[i] === "[") {
      const close = text.indexOf("](", i + 1);
      const end = close >= 0 ? text.indexOf(")", close + 2) : -1;
      if (close > i + 1 && end > close + 2 && !text.slice(i + 1, close).includes("[")) {
        const label = text.slice(i + 1, close);
        const href = text.slice(close + 2, end).trim();
        if (isAppHref(href)) out.push({ type: "link", href, children: parseInline(label) });
        else
          for (const piece of parseInline(label)) {
            if (piece.type === "text") push(piece.text);
            else out.push(piece);
          }
        i = end + 1;
        continue;
      }
    }
    push(text[i]);
    i += 1;
  }
  return out;
}

const bullet = /^\s*[-*•]\s+(.*)$/;
const numbered = /^\s*\d+[.)]\s+(.*)$/;
const heading = /^\s*#{1,6}\s+(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", children: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: "list", ordered: list.ordered, items: list.items.map(parseInline) });
    list = null;
  };

  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const b = line.match(bullet);
    const n = b ? null : line.match(numbered);
    if (b || n) {
      flushParagraph();
      const ordered = Boolean(n);
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((b ?? n)![1]);
      continue;
    }
    const h = line.match(heading);
    if (h) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", children: parseInline(h[1].replace(/\*\*/g, "")) });
      continue;
    }
    // An indented line straight after a list item carries on that item.
    if (list && /^\s+/.test(raw)) {
      list.items[list.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  return blocks;
}
