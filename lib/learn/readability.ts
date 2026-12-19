// Plain-words checks for lesson text. Pure, so the lesson check and the unit tests share them.
// Lessons are written for a Year 8 reader: short sentences and everyday words.

/** The highest Flesch-Kincaid grade a lesson caption or line may reach. */
export const MAX_GRADE = 8;
/** The most words a caption may have. */
export const MAX_CAPTION_WORDS = 15;

const DASHES = /[–—]/;

/** The words in a piece of text, ignoring punctuation. Numbers and shortcuts like "Cmd K" count as words. */
export function words(text: string): string[] {
  return text
    .replace(/[’']/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
}

/** How many sentences: runs of text ending in . ! or ?, with at least one. */
export function sentences(text: string): number {
  const parts = text
    .split(/[.!?]+(?:\s|$)/)
    .map((s) => s.trim())
    .filter((s) => words(s).length > 0);
  return Math.max(1, parts.length);
}

/**
 * An estimate of the syllables in one word: groups of vowels, less a silent final e. Good enough for a reading
 * level, which is itself an estimate. Digits count as one syllable a word, and short shortcuts like "K" as one.
 */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 1;
  if (w.length <= 3) return 1;
  const trimmed = w
    .replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, (m) => m.slice(0, 1))
    .replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * The Flesch-Kincaid grade level: 0.39 x words per sentence + 11.8 x syllables per word - 15.59.
 * Empty text is grade 0. The result is rounded to one decimal place.
 */
export function fleschKincaidGrade(text: string): number {
  const list = words(text);
  if (!list.length) return 0;
  const syl = list.reduce((sum, w) => sum + syllables(w), 0);
  const grade = 0.39 * (list.length / sentences(text)) + 11.8 * (syl / list.length) - 15.59;
  return Math.round(grade * 10) / 10;
}

export type TextProblem = { kind: "dash" | "too-long" | "grade"; detail: string };

/** Everything wrong with a caption and its optional second line, or an empty list. */
export function checkLessonText(caption: string, line?: string): TextProblem[] {
  const problems: TextProblem[] = [];
  const count = words(caption).length;
  if (count > MAX_CAPTION_WORDS) problems.push({ kind: "too-long", detail: `caption has ${count} words (most is ${MAX_CAPTION_WORDS})` });
  for (const text of [caption, line ?? ""]) if (DASHES.test(text)) problems.push({ kind: "dash", detail: `em or en dash in "${text}"` });
  const grade = fleschKincaidGrade([caption, line].filter(Boolean).join(" "));
  if (grade > MAX_GRADE) problems.push({ kind: "grade", detail: `reading grade ${grade} (most is ${MAX_GRADE})` });
  return problems;
}

/** Whether text has an em or en dash in it. */
export const hasDash = (text: string) => DASHES.test(text);
