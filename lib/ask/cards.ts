// The source cards under an answer. Pure, so it runs in the browser and is unit tested.
//
// A card is shown for each record the answer links to, in the order the answer links them. Its kind, title and
// project come from the records the assistant was given when one matches the link. Otherwise they are worked out
// from the link itself. Records found but not linked are not shown: the answer did not rely on them.

import { sourceTypeLabels, type AssistantSource, type SourceType } from "@/lib/knowledge/types";
import { parseMarkdown, type Inline } from "./markdown";

export type SourceCard = { href: string; type: SourceType | "page"; title: string; project: string | null };

const PATTERNS: [RegExp, SourceType][] = [
  [/^\/projects\/[^/]+\/tasks\/[^/?#]+/, "task"],
  [/^\/projects\/[^/]+\/mail\b/, "mail"],
  [/^\/inbox\/email\b/, "mail"],
  [/^\/projects\/[^/]+\/documents\/[^/?#]+/, "document"],
  [/^\/projects\/[^/]+\/meetings\/[^/?#]+/, "meeting"],
  [/^\/projects\/[^/]+\/visits?\/[^/?#]+/, "site_visit"],
  [/^\/projects\/[^/]+\/orders\b/, "order"],
  [/^\/projects\/[^/]+\/money\b/, "invoice"],
  [/^\/projects\/[^/]+\/(rooms\/[^/]+\/)?schemes\b/, "scheme"],
  [/^\/projects\/[^/]+\/schedule\b/, "room"],
  [/^\/projects\/[^/?#]+/, "project"],
  [/^\/clients\/[^/?#]+/, "client"],
  [/^\/leads\/[^/?#]+/, "lead"],
  [/^\/suppliers\/[^/?#]+/, "supplier"],
  [/^\/help\/[^/?#]+/, "help"],
  [/^\/learn\/[^?#]+/, "lesson"],
];

export function typeOfHref(href: string): SourceType | "page" {
  return PATTERNS.find(([re]) => re.test(href))?.[1] ?? "page";
}

/** Every app link in an answer, in order, without repeats. */
export function answerLinks(text: string): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = [];
  const seen = new Set<string>();
  const label = (nodes: Inline[]): string => nodes.map((n) => (n.type === "text" ? n.text : label(n.children))).join("");
  const walk = (nodes: Inline[]) => {
    for (const n of nodes) {
      if (n.type === "link") {
        if (!seen.has(n.href)) {
          seen.add(n.href);
          out.push({ href: n.href, label: label(n.children).trim() });
        }
      } else if (n.type === "bold") walk(n.children);
    }
  };
  for (const block of parseMarkdown(text)) {
    if (block.type === "list") block.items.forEach(walk);
    else walk(block.children);
  }
  return out;
}

const bare = (href: string) => href.split("#")[0];

/** The cards for an answer, from its links and the records the assistant was given. Products have their own cards, so are left out. */
export function sourceCards(answer: string, known: AssistantSource[], limit = 6): SourceCard[] {
  const byHref = new Map<string, AssistantSource>();
  for (const s of known) if (!byHref.has(bare(s.url))) byHref.set(bare(s.url), s);
  const cards: SourceCard[] = [];
  for (const link of answerLinks(answer)) {
    if (link.href.startsWith("/catalogue")) continue;
    const match = byHref.get(bare(link.href));
    cards.push(match ? { href: link.href, type: match.type, title: match.title, project: match.project } : { href: link.href, type: typeOfHref(link.href), title: link.label || link.href, project: null });
    if (cards.length >= limit) break;
  }
  return cards;
}

/** A record kind back from its label, for passages a searchRecords call returned. */
export function typeOfLabel(label: string): SourceType | null {
  const found = (Object.entries(sourceTypeLabels) as [SourceType, string][]).find(([, l]) => l === label);
  return found?.[0] ?? null;
}
