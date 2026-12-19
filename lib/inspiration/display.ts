// How inspiration is shown: tags in Title Case and a short name for each picture. Stored values never change.

const small = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);

/** "warm white oak" as "Warm White Oak". Small joining words stay lower case unless they come first. */
export function titleCase(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map((word, i) => (i > 0 && small.has(word.toLowerCase()) ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

/**
 * A short name for a picture. Its own title wins, unless it is only a label such as "AI Concept"; then the first two
 * style tags and the room, such as "Coastal Hamptons Living Room", or the first words of its description.
 */
export function itemTitle(item: { title: string | null; analysis: { styleTags: string[]; description: string } | null }, roomName: string | null, fallback: string): string {
  const generic = !item.title || /^(ai concept|uploaded|image|photo|pin)$/i.test(item.title.trim());
  if (!generic) return item.title!.trim();
  const tags = item.analysis?.styleTags.slice(0, 2).map(titleCase) ?? [];
  if (tags.length) return [...tags, roomName ?? "Look"].join(" ");
  const words = item.analysis?.description.split(/\s+/).slice(0, 6).join(" ").replace(/[.,;:]$/, "");
  return words ? titleCase(words) : fallback;
}

/** "a light filled living room" as "A light filled living room": sentence case for a prompt or a caption. */
export function sentenceCase(text: string): string {
  const t = text.trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}
