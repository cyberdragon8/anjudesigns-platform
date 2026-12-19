import { allSteps } from "@/content/learn/modules";
import type { LearnRole, LessonStep } from "@/content/learn/types";

// Matching app route patterns such as /projects/[projectId]/schedule to real addresses. Pure, for the browser and tests.

const cache = new Map<string, RegExp>();

/** A regular expression for a route pattern. Each [param] matches one path segment. */
export function routeRegex(pattern: string): RegExp {
  let re = cache.get(pattern);
  if (!re) {
    const body = pattern
      .split("/")
      .map((part) => (/^\[.+\]$/.test(part) ? "[^/]+" : part.replace(/[.*+?^${}()|\\]/g, "\\$&")))
      .join("/");
    re = new RegExp(`^${body}/?$`);
    cache.set(pattern, re);
  }
  return re;
}

/** How specific a pattern is: fixed segments count more than params, so /projects/new beats /projects/[projectId]. */
const specificity = (pattern: string) => pattern.split("/").reduce((n, part) => n + (part.startsWith("[") ? 1 : 3), 0);

/** The best matching route pattern for an address out of a list, or null. */
export function matchRoute(pathname: string, patterns: Iterable<string>): string | null {
  let best: string | null = null;
  for (const p of patterns) if (routeRegex(p).test(pathname) && (!best || specificity(p) > specificity(best))) best = p;
  return best;
}

/** The names of the params in a route pattern, in order. */
export function routeParams(pattern: string): string[] {
  return [...pattern.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
}

/** Fills a route pattern's params. Returns null when one is missing. */
export function fillRoute(pattern: string, values: Record<string, string | null | undefined>): string | null {
  let missing = false;
  const out = pattern.replace(/\[([^\]]+)\]/g, (_, name: string) => {
    const v = values[name];
    if (!v) missing = true;
    return encodeURIComponent(v ?? "");
  });
  return missing ? null : out;
}

/** The steps that point at a page, for one role, in lesson order. */
export function stepsForRoute(route: string, role: LearnRole | null, steps: LessonStep[] = allSteps): LessonStep[] {
  return steps.filter((s) => s.route === route && (!role || s.roles.includes(role)));
}
