import { allSteps, getModule } from "@/content/learn/modules";
import type { LearnRole, LessonStep } from "@/content/learn/types";

// Finding lessons from a few typed words, such as "how do I add a lead". Pure, for Search and the tests.

const filler = new Set(["a", "an", "the", "i", "do", "does", "how", "to", "my", "me", "for", "of", "in", "on", "can", "where", "what", "is", "are", "and", "or", "with", "you", "your", "we"]);

/** The words that matter in a question, lower case. */
export function keyWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !filler.has(w));
}

/** Lessons whose title, caption, line or module name hold every key word (a word may match the start of another). */
export function lessonMatches(query: string, role: LearnRole | null, limit = 4): LessonStep[] {
  const words = keyWords(query);
  if (!role || !words.length) return [];
  const out: LessonStep[] = [];
  for (const s of allSteps) {
    const mod = getModule(s.module);
    if (!s.roles.includes(role) || !mod || mod.pendingCapture) continue;
    const text = ` ${[s.title, s.caption, s.line ?? "", mod.title].join(" ").toLowerCase().replace(/[^a-z0-9\s]/g, " ")}`;
    if (words.every((w) => text.includes(` ${w.replace(/s$/, "")}`))) out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}
