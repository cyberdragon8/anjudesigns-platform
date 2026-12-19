// Scope and deliverables wording as a short lead line and a list of points, which is how designers think of them.
// The wording is stored as text with a dash at the start of each point, so it converts both ways without loss:
// anything after the first list, such as a second paragraph, is kept as it was.

export type WordingList = { lead: string; items: string[]; after: string };

export function toList(text: string): WordingList {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const first = lines.findIndex((l) => /^\s*[-*•]\s+/.test(l));
  if (first < 0) return { lead: text.trim(), items: [], after: "" };
  let end = first;
  while (end < lines.length && (/^\s*[-*•]\s+/.test(lines[end]) || (lines[end].trim() === "" && /^\s*[-*•]\s+/.test(lines[end + 1] ?? "")))) end++;
  return {
    lead: lines.slice(0, first).join("\n").trim(),
    items: lines
      .slice(first, end)
      .filter((l) => l.trim())
      .map((l) => l.replace(/^\s*[-*•]\s+/, "").trim()),
    after: lines.slice(end).join("\n").trim(),
  };
}

export function fromList(list: WordingList): string {
  const items = list.items.map((i) => i.trim()).filter(Boolean);
  return [list.lead.trim(), items.map((i) => `- ${i}`).join("\n"), list.after.trim()].filter(Boolean).join("\n\n");
}
