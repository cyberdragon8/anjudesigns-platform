import { moneyInputValue, parseMoney } from "@/lib/pricing/money";
import { defaultTerms } from "./defaults";
import type { AgreementContent, Clause, ProposalType, ScopeSection, TermValues } from "./types";

// The builder's form values and the agreement content they stand for. Amounts are text in the form and whole
// cents in the content. Pure, so the live preview can turn the form into the agreement as the designer types.

export type AgreementForm = {
  type: ProposalType;
  title: string;
  client: { name: string; attention: string; address: string; phone: string; email: string };
  siteAddress: string;
  rooms: string;
  serviceName: string;
  projectText: string;
  feeExGst: string;
  depositPercent: string;
  balanceBusinessDays: string;
  feeText: string;
  scopeIntro: string;
  scope: ScopeSection[];
  deliverables: string;
  budgetLabel: string;
  budgetAmount: string;
  budgetText: string;
  hourlyRate: string;
  revisionRounds: string;
  paymentDays: string;
  interestRate: string;
  damageReportDays: string;
  storageDays: string;
  noticeDays: string;
  clauses: Clause[];
  depositInvoice: boolean;
};

// "Living Room, Dining Room, Main Bedroom", or one room a line, into a list.
export function roomsFromText(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/\n|,|;/)
    .map((r) => r.trim().replace(/\s+/g, " "))
    .filter((r) => r.length > 0 && r.length <= 80 && !seen.has(r.toLowerCase()) && seen.add(r.toLowerCase()))
    .slice(0, 60);
}

export const roomsToText = (rooms: string[]) => rooms.join(", ");

const percentText = (bps: number) => String(Number((bps / 100).toFixed(2)));

export function formFromContent(content: AgreementContent, type: ProposalType): AgreementForm {
  return {
    type,
    title: content.title,
    client: { ...content.client },
    siteAddress: content.siteAddress,
    rooms: roomsToText(content.rooms),
    serviceName: content.serviceName,
    projectText: content.projectText,
    feeExGst: content.fee.exGstCents ? moneyInputValue(content.fee.exGstCents) : "",
    depositPercent: percentText(content.fee.depositBps),
    balanceBusinessDays: String(content.fee.balanceBusinessDays),
    feeText: content.feeText,
    scopeIntro: content.scopeIntro,
    scope: content.scope.map((s) => ({ ...s })),
    deliverables: content.deliverables,
    budgetLabel: content.budget.label,
    budgetAmount: content.budget.cents == null ? "" : moneyInputValue(content.budget.cents),
    budgetText: content.budget.text,
    hourlyRate: moneyInputValue(content.hourlyRateCents),
    revisionRounds: String(content.revisionRounds),
    ...termsToForm({ ...defaultTerms, ...content.terms }),
    clauses: content.clauses.map((c) => ({ ...c })),
    depositInvoice: content.depositInvoice,
  };
}

const wholeNumber = (text: string, min: number, max: number, fallback: number) => {
  const n = Number(text);
  return /^\d+$/.test(text.trim()) && n >= min && n <= max ? n : fallback;
};

// Form values back into content. The studio's details, the date and GST registration are not on the form, so
// they come from the saved content. Anything that does not parse keeps the saved value, so the preview never
// breaks while the designer is part way through typing.
export function contentFromForm(form: AgreementForm, base: AgreementContent): AgreementContent {
  const fee = parseMoney(form.feeExGst);
  const percent = Number(form.depositPercent);
  const budget = form.budgetAmount.trim() === "" ? null : parseMoney(form.budgetAmount);
  const rate = parseMoney(form.hourlyRate);
  return {
    ...base,
    title: form.title,
    client: { ...form.client },
    siteAddress: form.siteAddress,
    rooms: roomsFromText(form.rooms),
    serviceName: form.serviceName,
    projectText: form.projectText,
    fee: {
      ...base.fee,
      exGstCents: form.feeExGst.trim() === "" ? 0 : (fee ?? base.fee.exGstCents),
      depositBps: /^\d{1,3}(\.\d{1,2})?$/.test(form.depositPercent.trim()) && percent <= 100 ? Math.round(percent * 100) : base.fee.depositBps,
      balanceBusinessDays: wholeNumber(form.balanceBusinessDays, 0, 60, base.fee.balanceBusinessDays),
    },
    feeText: form.feeText,
    scopeIntro: form.scopeIntro,
    scope: form.scope.map((s) => ({ heading: s.heading, body: s.body })),
    deliverables: form.deliverables,
    budget: { label: form.budgetLabel, cents: form.budgetAmount.trim() === "" ? null : (budget ?? base.budget.cents), text: form.budgetText },
    hourlyRateCents: rate ?? base.hourlyRateCents,
    revisionRounds: wholeNumber(form.revisionRounds, 0, 10, base.revisionRounds),
    terms: termsFromForm(form, { ...defaultTerms, ...base.terms }),
    clauses: form.clauses.map((c) => ({ key: c.key, heading: c.heading, body: c.body, enabled: Boolean(c.enabled) })),
    depositInvoice: form.depositInvoice,
  };
}

// The numbers the terms use, between the form and the settings or content.
export const termsToForm = (t: TermValues) => ({
  paymentDays: String(t.paymentDays),
  interestRate: percentText(t.interestRateBps),
  damageReportDays: String(t.damageReportDays),
  storageDays: String(t.storageDays),
  noticeDays: String(t.noticeDays),
});

export function termsFromForm(f: { paymentDays: string; interestRate: string; damageReportDays: string; storageDays: string; noticeDays: string }, base: TermValues): TermValues {
  const rate = Number(f.interestRate);
  return {
    paymentDays: wholeNumber(f.paymentDays, 0, 120, base.paymentDays),
    interestRateBps: /^\d{1,2}(\.\d{1,2})?$/.test(f.interestRate.trim()) && rate <= 50 ? Math.round(rate * 100) : base.interestRateBps,
    damageReportDays: wholeNumber(f.damageReportDays, 1, 60, base.damageReportDays),
    storageDays: wholeNumber(f.storageDays, 0, 365, base.storageDays),
    noticeDays: wholeNumber(f.noticeDays, 1, 90, base.noticeDays),
    orderDepositBps: base.orderDepositBps,
  };
}
