import type { HelpArticle } from "@/content/help/registry";
import type { HelpTask } from "@/content/help/tasks";
import type { LearnRole, LessonStep } from "@/content/learn/types";
import { keyWords, lessonMatches } from "@/lib/learn/search";

// The Help Centre search: tasks, articles and Learn lessons for a few typed words, such as "how do I order".
// Pure, for the search box and the tests.

const norm = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ")}`;

/** Whether every key word starts a word in the text. "orders" also finds "order". */
function hits(words: string[], text: string) {
  const t = norm(text);
  return words.every((w) => t.includes(` ${w}`) || t.includes(` ${w.replace(/s$/, "")}`));
}

export type HelpResults = { tasks: HelpTask[]; articles: HelpArticle[]; lessons: LessonStep[] };

export function findHelp(query: string, data: { tasks: HelpTask[]; articles: HelpArticle[]; role: LearnRole | null }): HelpResults {
  const words = keyWords(query);
  if (!words.length) return { tasks: [], articles: [], lessons: [] };
  const tasks = data.tasks.filter((t) => hits(words, `${t.title} ${t.keywords.join(" ")}`)).slice(0, 4);
  const articles = data.articles
    .map((a) => ({ a, title: hits(words, a.title), any: hits(words, `${a.title} ${a.summary} ${a.category} ${a.keywords.join(" ")}`) }))
    .filter((x) => x.any)
    .sort((x, y) => Number(y.title) - Number(x.title))
    .map((x) => x.a)
    .slice(0, 8);
  return { tasks, articles, lessons: lessonMatches(query, data.role, 4) };
}
