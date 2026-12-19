import type { HowTo } from "@/content/help/howto";
import type { PictureTarget } from "@/content/learn/pictures";
import type { LessonModule } from "@/content/learn/types";
import { checkLessonText, hasDash, fleschKincaidGrade, MAX_GRADE } from "./readability";

// The rules behind `pnpm learn:check`, as a pure function over the lessons and the source text, so it can be tested.

export type CheckInput = {
  modules: LessonModule[];
  /** Every source file under app/ and components/, as path and text. */
  sources: { path: string; text: string }[];
  /** Every signed in page route, such as /projects/[projectId]/schedule. */
  routes: string[];
  exempt: Record<string, string>;
  helpSlugs: string[];
  /** The visual how-tos on help articles (content/help/howto.ts). */
  howTos?: HowTo[];
  /** Pictures taken for help only (content/learn/pictures.ts). */
  pictures?: PictureTarget[];
};

export type CheckResult = { errors: string[]; notes: string[] };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Whether an anchor is in the source. A literal data-guide="x" (or a guide="x" prop passed down to one) counts.
 * So does a template family, such as data-guide={`nav.${item.icon}`}, when the last part is one of that family's
 * known keys, found as `key: "x"` or `x:` in the files that define them.
 */
export function anchorExists(anchor: string, sources: CheckInput["sources"]): boolean {
  const literal = new RegExp(`(?:data-guide|guide)=\\{?["'\`]${escape(anchor)}["'\`]`);
  if (sources.some((s) => literal.test(s.text))) return true;
  // A value picked in place, such as data-guide={id === "pinterest" ? "inspiration.pinterest" : undefined}.
  const quoted = new RegExp(`data-guide=\\{[^}\\n]*["']${escape(anchor)}["']`);
  if (sources.some((s) => quoted.test(s.text))) return true;
  const dot = anchor.lastIndexOf(".");
  if (dot < 0) return false;
  const family = anchor.slice(0, dot + 1);
  const key = anchor.slice(dot + 1);
  const template = new RegExp(`data-guide=\\{\`${escape(family)}\\$\\{`);
  if (!sources.some((s) => template.test(s.text))) return false;
  const keyDef = new RegExp(`(?:key:\\s*["']${escape(key)}["']|^\\s*["']?${escape(key)}["']?\\s*:)`, "m");
  return sources.some((s) => keyDef.test(s.text));
}

export function runLearnCheck(input: CheckInput): CheckResult {
  const errors: string[] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  const covered = new Set<string>();
  const routeSet = new Set(input.routes);

  for (const m of input.modules) {
    if (hasDash(m.title) || hasDash(m.summary)) errors.push(`${m.id}: em or en dash in the title or summary`);
    if (fleschKincaidGrade(m.summary) > MAX_GRADE) errors.push(`${m.id}: summary reads at grade ${fleschKincaidGrade(m.summary)} (most is ${MAX_GRADE})`);
    if (m.pendingCapture) notes.push(`${m.id}: pending capture, so its anchors are not checked yet`);
    if (!m.steps.length) errors.push(`${m.id}: has no steps`);
    for (const s of m.steps) {
      if (seen.has(s.id)) errors.push(`${s.id}: step id used twice`);
      seen.add(s.id);
      covered.add(s.route);
      if (!routeSet.has(s.route) && !m.pendingCapture) errors.push(`${s.id}: route ${s.route} is not a page`);
      if (!input.helpSlugs.includes(s.help)) errors.push(`${s.id}: help article "${s.help}" does not exist`);
      if ((s.markers?.length ?? 0) > 2) errors.push(`${s.id}: at most three markers in all`);
      if (!s.roles.length) errors.push(`${s.id}: no roles`);
      if (!Number.isInteger(s.version) || s.version < 1) errors.push(`${s.id}: version must be a whole number from 1`);
      if (s.changed && !/^\d{4}-\d{2}-\d{2}$/.test(s.changed)) errors.push(`${s.id}: changed must be YYYY-MM-DD`);
      if (hasDash(s.title)) errors.push(`${s.id}: em or en dash in the title`);
      for (const p of checkLessonText(s.caption, s.line)) errors.push(`${s.id}: ${p.detail}`);
      if (!m.pendingCapture) {
        for (const anchor of [s.target, ...(s.markers ?? [])]) {
          if (!anchorExists(anchor, input.sources)) errors.push(`${s.id}: anchor "${anchor}" is not in app/ or components/ (add data-guide="${anchor}")`);
        }
      }
    }
  }

  // Help how-tos: one short Year 8 sentence a step, each with a real picture.
  const stepIds = new Set(input.modules.filter((m) => !m.pendingCapture).flatMap((m) => m.steps.map((s) => s.id)));
  for (const pic of input.pictures ?? []) {
    if (stepIds.has(pic.id)) errors.push(`${pic.id}: picture id used twice`);
    stepIds.add(pic.id);
    if (!routeSet.has(pic.route)) errors.push(`${pic.id}: route ${pic.route} is not a page`);
    for (const anchor of [pic.target, ...(pic.markers ?? [])]) if (!anchorExists(anchor, input.sources)) errors.push(`${pic.id}: anchor "${anchor}" is not in app/ or components/`);
  }
  const howSlugs = new Set<string>();
  for (const h of input.howTos ?? []) {
    const where = `help ${h.slug}`;
    if (howSlugs.has(h.slug)) errors.push(`${where}: how-to written twice`);
    howSlugs.add(h.slug);
    if (!input.helpSlugs.includes(h.slug)) errors.push(`${where}: no help article with that slug`);
    for (const p of checkLessonText(h.purpose)) errors.push(`${where}: purpose ${p.detail}`);
    if (!h.steps.length) errors.push(`${where}: has no steps`);
    h.steps.forEach((step, i) => {
      for (const p of checkLessonText(step.text)) errors.push(`${where} step ${i + 1}: ${p.detail}`);
      if (!step.picture) errors.push(`${where} step ${i + 1}: has no picture`);
      else if (!stepIds.has(step.picture)) errors.push(`${where} step ${i + 1}: picture "${step.picture}" is not a Learn step or a help picture`);
    });
    for (const id of h.showMe ?? []) if (!stepIds.has(id)) errors.push(`${where}: Show Me step "${id}" is not a Learn step`);
    for (const q of h.problems) {
      if (hasDash(q.q) || hasDash(q.a)) errors.push(`${where}: em or en dash in a common problem`);
      if (fleschKincaidGrade(`${q.q} ${q.a}`) > MAX_GRADE) errors.push(`${where}: common problem "${q.q}" reads above grade ${MAX_GRADE}`);
    }
    for (const r of h.related) if (!input.helpSlugs.includes(r)) errors.push(`${where}: related article "${r}" does not exist`);
  }

  for (const route of input.routes) {
    if (!covered.has(route) && !(route in input.exempt)) errors.push(`${route}: signed in page with no Learn step. Add a step, or add it to content/learn/coverage.ts with a reason`);
  }
  for (const route of Object.keys(input.exempt)) {
    if (!routeSet.has(route)) errors.push(`${route}: in the exemption list but no such page. Remove it from content/learn/coverage.ts`);
    else if (covered.has(route)) notes.push(`${route}: has a step and an exemption. The exemption can go`);
  }
  return { errors, notes };
}
