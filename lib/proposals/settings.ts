import { blankStudio, defaultClauseByKey, defaultClauses, defaultProposalSettings, defaultTerms, legacyFeeText, libraryClause, orderClauses } from "./defaults";
import { isClauseGroup, isProposalType, proposalTypes, type ClauseNotice, type FeeRules, type LibraryClause, type ProposalSettings, type ProposalType, type StudioParty, type TermValues, type TypeDefaults } from "./types";

// A studio's saved proposal settings, with the defaults filling anything missing or out of range. Pure, so
// pages, actions and tests share it.

type Row = {
  studio: unknown;
  hourlyRateCents: number;
  revisionRounds: number;
  expiryDays: number;
  feeRules: unknown;
  projectText: string;
  feeText: string;
  clauses: unknown;
  types: unknown;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const int = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fallback);

function studioFrom(v: unknown): StudioParty {
  if (!v || typeof v !== "object") return blankStudio;
  const o = v as Record<string, unknown>;
  return { legalName: str(o.legalName), abn: str(o.abn), address: str(o.address), phone: str(o.phone), email: str(o.email), website: str(o.website), contactLines: strings(o.contactLines), signatories: strings(o.signatories) };
}

function feeRulesFrom(v: unknown): FeeRules {
  const d = defaultProposalSettings.feeRules;
  if (!v || typeof v !== "object") return d;
  const o = v as Record<string, unknown>;
  const per = (o.perRoomCents && typeof o.perRoomCents === "object" ? o.perRoomCents : {}) as Record<string, unknown>;
  return {
    method: o.method === "percent_of_budget" || o.method === "fixed" ? o.method : "per_room",
    perRoomCents: Object.fromEntries(proposalTypes.map((t) => [t, int(per[t], 0, 100_000_000, d.perRoomCents[t])])) as Record<ProposalType, number>,
    percentBps: int(o.percentBps, 0, 10_000, d.percentBps),
    fixedCents: int(o.fixedCents, 0, 100_000_000, d.fixedCents),
    minimumCents: int(o.minimumCents, 0, 100_000_000, d.minimumCents),
    roundToCents: int(o.roundToCents, 100, 1_000_000, d.roundToCents),
  };
}

export type MergedClauses = { clauses: LibraryClause[]; removed: string[]; notices: ClauseNotice[] };

// A studio's saved clause library merged with the standard one, without losing anything the studio wrote:
// - the studio's clauses keep their wording and order;
// - standard clauses added since the studio last saved are added in their place, on or off as standard, and noted
//   as new until the studio saves its library;
// - standard clauses whose wording has changed since the studio accepted them are noted as updated, for the
//   studio to accept or keep its own. A clause still word for word the same moves on quietly;
// - standard clauses the studio removed stay removed.
export function mergeClauses(v: unknown): MergedClauses {
  if (!Array.isArray(v)) return { clauses: defaultClauses.map(libraryClause), removed: [], notices: [] };
  const removed = new Set<string>();
  const kept: LibraryClause[] = [];
  const notices: ClauseNotice[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    if (o.removed === true && str(o.key)) {
      removed.add(str(o.key));
      continue;
    }
    const heading = str(o.heading).trim();
    if (!heading) continue;
    const key = str(o.key) || heading.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    if (kept.some((c) => c.key === key)) continue;
    const d = defaultClauseByKey.get(key);
    const types = Array.isArray(o.types) ? o.types.filter(isProposalType) : null;
    let baseVersion = int(o.baseVersion, 1, 1000, 1);
    const body = str(o.body);
    if (d && baseVersion < d.version) {
      if (body === d.body && heading === d.heading) baseVersion = d.version;
      else notices.push({ key, kind: "updated", heading: d.heading, change: d.change });
    }
    kept.push({
      key,
      heading,
      summary: typeof o.summary === "string" ? o.summary : (d?.summary ?? ""),
      body,
      group: isClauseGroup(o.group) ? o.group : (d?.group ?? "General"),
      enabledByDefault: o.enabledByDefault !== false,
      types: types ?? (d ? [...d.types] : [...proposalTypes]),
      recommended: typeof o.recommended === "boolean" ? o.recommended : (d?.recommended ?? false),
      baseVersion,
    });
  }
  // Standard clauses the studio has never seen go in after the standard clause before them.
  const clauses = [...kept];
  defaultClauses.forEach((d, i) => {
    if (removed.has(d.key) || clauses.some((c) => c.key === d.key)) return;
    const before = defaultClauses.slice(0, i).reverse().find((p) => clauses.some((c) => c.key === p.key));
    const at = before ? clauses.findIndex((c) => c.key === before.key) + 1 : 0;
    clauses.splice(at, 0, libraryClause(d));
    // Optional terms that start switched off arrive quietly. Only terms that change proposals are announced.
    if (d.enabledByDefault) notices.push({ key: d.key, kind: "new", heading: d.heading, change: d.change });
  });
  return { clauses, removed: [...removed], notices };
}

// What a studio's library is saved as: its clauses in agreement order, and a marker for each standard clause it
// took out, so that clause is not added back.
export function libraryToSave(clauses: LibraryClause[], previouslyRemoved: string[] = []) {
  const keys = new Set(clauses.map((c) => c.key));
  const removed = [...new Set([...previouslyRemoved, ...defaultClauses.map((d) => d.key)])].filter((k) => !keys.has(k) && defaultClauseByKey.has(k));
  return [...orderClauses(clauses), ...removed.map((key) => ({ key, removed: true as const }))];
}

function termsFrom(v: unknown): TermValues {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const d = defaultTerms;
  return {
    paymentDays: int(o.paymentDays, 0, 120, d.paymentDays),
    interestRateBps: int(o.interestRateBps, 0, 5000, d.interestRateBps),
    damageReportDays: int(o.damageReportDays, 1, 60, d.damageReportDays),
    storageDays: int(o.storageDays, 0, 365, d.storageDays),
    noticeDays: int(o.noticeDays, 1, 90, d.noticeDays),
    orderDepositBps: int(o.orderDepositBps, 0, 10_000, d.orderDepositBps),
  };
}

// The rest of what is kept in the fee rules: the deposit and balance, sending, and how far through setup the
// studio is. Anything missing or out of range falls back to the standard settings.
function extrasFrom(v: unknown): Pick<ProposalSettings, "depositBps" | "balanceBusinessDays" | "sending" | "setup"> {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const d = defaultProposalSettings;
  const sending = (o.sending && typeof o.sending === "object" ? o.sending : {}) as Record<string, unknown>;
  const setup = (o.setup && typeof o.setup === "object" ? o.setup : {}) as Record<string, unknown>;
  return {
    depositBps: typeof o.depositBps === "number" && Number.isInteger(o.depositBps) && o.depositBps >= 0 && o.depositBps <= 10_000 ? o.depositBps : null,
    balanceBusinessDays: int(o.balanceBusinessDays, 0, 60, d.balanceBusinessDays),
    sending: { message: str(sending.message).slice(0, 2000), reminderDays: int(sending.reminderDays, 0, 30, d.sending.reminderDays) },
    setup: { fees: setup.fees === true, payment: setup.payment === true, types: setup.types === true, terms: setup.terms === true },
  };
}

function typesFrom(v: unknown): Record<ProposalType, TypeDefaults> {
  const saved = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(
    proposalTypes.map((t) => {
      const d = defaultProposalSettings.types[t];
      const o = (saved[t] && typeof saved[t] === "object" ? saved[t] : {}) as Record<string, unknown>;
      const scope = Array.isArray(o.scope)
        ? o.scope.flatMap((s) => (s && typeof s === "object" && str((s as Record<string, unknown>).heading).trim() ? [{ heading: str((s as Record<string, unknown>).heading), body: str((s as Record<string, unknown>).body) }] : []))
        : d.scope;
      return [
        t,
        {
          serviceName: str(o.serviceName) || d.serviceName,
          scopeIntro: typeof o.scopeIntro === "string" ? o.scopeIntro : d.scopeIntro,
          scope,
          deliverables: typeof o.deliverables === "string" ? o.deliverables : d.deliverables,
          budgetLabel: str(o.budgetLabel) || d.budgetLabel,
          budgetText: typeof o.budgetText === "string" ? o.budgetText : d.budgetText,
        },
      ];
    }),
  ) as Record<ProposalType, TypeDefaults>;
}

export function proposalSettingsFrom(row: Row | null | undefined): ProposalSettings {
  if (!row) return defaultProposalSettings;
  const d = defaultProposalSettings;
  const library = mergeClauses(row.clauses);
  // Payment terms still word for word the old standard move to the new standard. Edited ones are flagged.
  const feeText = !row.feeText || row.feeText === legacyFeeText ? d.feeText : row.feeText;
  return {
    studio: studioFrom(row.studio),
    hourlyRateCents: int(row.hourlyRateCents, 0, 10_000_000, d.hourlyRateCents),
    revisionRounds: int(row.revisionRounds, 0, 10, d.revisionRounds),
    expiryDays: int(row.expiryDays, 1, 60, d.expiryDays),
    feeRules: feeRulesFrom(row.feeRules),
    projectText: row.projectText || d.projectText,
    feeText,
    clauses: library.clauses,
    removedClauseKeys: library.removed,
    clauseNotices: library.notices,
    feeTextNeedsReview: /non-?refundable/i.test(feeText) && !/law/i.test(feeText),
    terms: termsFrom((row.feeRules as { terms?: unknown } | null)?.terms),
    ...extrasFrom(row.feeRules),
    types: typesFrom(row.types),
    saved: true,
  };
}

// The signing times a designer can choose, with the studio's own default always offered.
export function expiryChoices(defaultDays: number): { value: string; label: string }[] {
  const days = [...new Set([7, 14, 30, defaultDays])].sort((a, b) => a - b);
  return days.map((d) => ({ value: String(d), label: `${d} days` }));
}
