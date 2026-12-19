import { defaultClauseByKey, libraryClause } from "./defaults";
import type { Clause, LibraryClause } from "./types";

// The few yes or no questions a designer answers about the standard terms. Each answer switches particular terms
// on or off. The wording of those terms is never changed here, so a studio's own edits are kept.

export type TermChoice = {
  key: "photography" | "interest" | "cooling_off" | "staff";
  question: string;
  hint: string;
  // Terms switched on for yes. For no they are switched off, and any in `instead` are switched on.
  on: string[];
  instead: string[];
};

export const termChoices: TermChoice[] = [
  { key: "photography", question: "May we photograph the finished project for our portfolio?", hint: "Never with the address or the client's name, and the client can say no.", on: ["photography"], instead: [] },
  { key: "interest", question: "Charge interest on late payments?", hint: "Only after a written reminder, and never on an amount the client is disputing.", on: ["late_payment"], instead: ["late_payment_basic"] },
  { key: "cooling_off", question: "Include a change of mind period before work starts?", hint: "A full refund of the deposit if they change their mind within five business days and before work starts.", on: ["cooling_off"], instead: [] },
  { key: "staff", question: "Ask clients not to hire our staff directly?", hint: "For six months after the project ends.", on: ["non_solicitation"], instead: [] },
];

export type ChoiceValues = Record<TermChoice["key"], boolean>;

// The answer a list of terms gives: yes when every term the yes switches on is on.
export function choiceValues(isOn: (key: string) => boolean | undefined): ChoiceValues {
  return Object.fromEntries(termChoices.map((c) => [c.key, c.on.every((k) => isOn(k) === true)])) as ChoiceValues;
}

export const libraryChoices = (library: LibraryClause[]) => choiceValues((k) => library.find((c) => c.key === k)?.enabledByDefault);
export const contentChoices = (clauses: Clause[]) => choiceValues((k) => clauses.find((c) => c.key === k)?.enabled);

// What each answer means for the library: terms switched on or off by default. A standard term the studio no longer
// has is added back only when an answer needs it switched on.
export function applyLibraryChoices(library: LibraryClause[], values: Partial<ChoiceValues>): LibraryClause[] {
  let next = library.map((c) => ({ ...c }));
  for (const choice of termChoices) {
    const value = values[choice.key];
    if (value === undefined) continue;
    const want = new Map<string, boolean>([...choice.on.map((k) => [k, value] as const), ...choice.instead.map((k) => [k, !value] as const)]);
    for (const [key, on] of want) {
      const found = next.find((c) => c.key === key);
      if (found) found.enabledByDefault = on;
      else if (on) {
        const d = defaultClauseByKey.get(key);
        if (d) next = [...next, { ...libraryClause(d), enabledByDefault: true }];
      }
    }
  }
  return next;
}

// The same for one proposal's terms. A missing standard term is added next to the one it replaces.
export function applyContentChoice(clauses: Clause[], key: TermChoice["key"], value: boolean): Clause[] {
  const choice = termChoices.find((c) => c.key === key);
  if (!choice) return clauses;
  let next = clauses.map((c) => ({ ...c }));
  const want = new Map<string, boolean>([...choice.on.map((k) => [k, value] as const), ...choice.instead.map((k) => [k, !value] as const)]);
  for (const [k, on] of want) {
    const found = next.find((c) => c.key === k);
    if (found) found.enabled = on;
    else if (on) {
      const d = defaultClauseByKey.get(k);
      if (!d) continue;
      const partner = [...choice.on, ...choice.instead].find((p) => p !== k && next.some((c) => c.key === p));
      const at = partner ? next.findIndex((c) => c.key === partner) + 1 : next.length;
      next = [...next.slice(0, at), { key: d.key, heading: d.heading, body: d.body, enabled: true }, ...next.slice(at)];
    }
  }
  return next;
}

// Plain English summary of the standard terms, for Proposal Settings and the builder.
export const termsSummary = [
  "Payment: invoices are paid within the days you set, and deposits are applied to the fee and orders.",
  "Changes: anything outside the agreed scope is agreed in writing and priced first, at your hourly rate.",
  "Approvals and budgets: approved selections are final, and budgets are a guide until a quote is approved.",
  "Ordering and delivery: lead times are estimates, damage is reported within the days you set, then storage costs apply.",
  "Returns: change of mind only where the supplier allows. Faulty goods are covered by consumer law.",
  "Builders and trades: the client engages them directly, and you do not supervise or certify building work.",
  "Your designs: you keep the copyright, and the client can use the designs for this home once paid.",
  "Liability: work done with care and skill, a cap tied to the design fee where the law allows, and consumer law always applies.",
  "Ending early: either side can end it with notice, paying for work done and orders already placed.",
  "Disputes: talk first, then mediation, then the courts of Queensland.",
];
