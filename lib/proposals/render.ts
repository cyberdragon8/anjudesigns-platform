import { formatMoney, formatPercent } from "@/lib/pricing/money";
import { defaultTerms, orderClauses } from "./defaults";
import { feeBreakdown, feeHeadline, listText, numberWords } from "./fees";
import { proposalTypeLabels, type AgreementContent, type AgreementDocument, type Block, type Clause, type DocSection, type LibraryClause, type ProposalSettings, type ProposalType } from "./types";
import { formatAbn, formatAuPhone } from "@/lib/validation/common";

// Turns what the designer wrote into the agreement the client reads: placeholders filled, amounts worked out,
// clauses chosen. Pure, so the live preview in the browser, the PDF, the signing page and the tests all
// produce exactly the same document.

const longDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function agreementDateText(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? longDate.format(new Date(`${date}T00:00:00Z`)) : "";
}

// What each placeholder becomes for this proposal. Anything not filled in yet shows as a bracketed label, so
// the gap is obvious in the preview.
export function placeholderValues(content: AgreementContent, type: ProposalType): Record<string, string> {
  const fee = feeBreakdown(content.fee.exGstCents, content.fee.gstRegistered, content.fee.depositBps);
  const or = (value: string, label: string) => value.trim() || `[${label}]`;
  const rate = formatMoney(content.hourlyRateCents);
  const terms = { ...defaultTerms, ...content.terms };
  return {
    clientName: or(content.client.name, "Client Name"),
    attention: or(content.client.attention || content.client.name, "Client Name"),
    clientFirstNames: or(content.client.attention || content.client.name, "Client Name"),
    siteAddress: or(content.siteAddress, "Site Address"),
    studioLegalName: or(content.studio.legalName, "Studio Legal Name"),
    studioAddress: or(content.studio.address, "Studio Address"),
    agreementDate: agreementDateText(content.date) || "[Date Sent]",
    serviceName: or(content.serviceName, "Services"),
    typeName: proposalTypeLabels[type],
    designFeeExGst: formatMoney(fee.exGstCents),
    designFeeIncGst: formatMoney(fee.incGstCents),
    depositPercent: formatPercent(content.fee.depositBps),
    depositAmount: formatMoney(fee.depositCents),
    balanceDays: numberWords(content.fee.balanceBusinessDays),
    roomList: listText(content.rooms) || "rooms agreed with the Client",
    budget: content.budget.cents == null ? "[Budget]" : formatMoney(content.budget.cents),
    hourlyRate: content.fee.gstRegistered ? `${rate} + GST` : rate,
    revisionRounds: numberWords(content.revisionRounds),
    paymentDays: numberWords(terms.paymentDays),
    interestRate: `${formatPercent(terms.interestRateBps)} a year`,
    damageDays: numberWords(terms.damageReportDays),
    storageDays: numberWords(terms.storageDays),
    noticeDays: numberWords(terms.noticeDays),
    orderDeposit: formatPercent(terms.orderDepositBps),
  };
}

// Replaces {name} with its value. A name that is not known is left as written, so a typo is easy to spot.
export function fillPlaceholders(text: string, values: Record<string, string>): string {
  return text.replace(/\{([A-Za-z]+)\}/g, (whole, key: string) => (Object.hasOwn(values, key) ? values[key] : whole));
}

// Placeholders in a piece of text that are not known, such as a misspelt {clientNmae}.
export function unknownPlaceholders(text: string, values: Record<string, string>): string[] {
  return [...new Set([...text.matchAll(/\{([A-Za-z]+)\}/g)].map((m) => m[1]).filter((key) => !Object.hasOwn(values, key)))];
}

// Paragraphs, bullet lists and sub-headings from plain text. A line starting with "- " is a bullet, a line
// starting with "## " is a sub-heading, and a blank line ends a paragraph.
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: "p", text: paragraph.join(" ") });
    paragraph = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const heading = line.match(/^#{2,3}\s+(.*)$/);
    if (bullet) {
      flush();
      const last = blocks.at(-1);
      if (last?.type === "ul") last.items.push(bullet[1]);
      else blocks.push({ type: "ul", items: [bullet[1]] });
    } else if (heading) {
      flush();
      blocks.push({ type: "h", text: heading[1] });
    } else if (line === "") flush();
    else paragraph.push(line);
  }
  flush();
  return blocks;
}

// The clauses that make it into the agreement, in order: switched on, with a heading and some text.
export function selectedClauses(clauses: Clause[]): Clause[] {
  return clauses.filter((c) => c.enabled && c.heading.trim() && c.body.trim());
}

// A new proposal's clauses: the studio's library in agreement order, each switched on when the studio has it on by
// default for this type of proposal.
export function clausesFromLibrary(library: LibraryClause[], type: ProposalType): Clause[] {
  return orderClauses(library).map((c) => ({ key: c.key, heading: c.heading, body: c.body, enabled: c.enabledByDefault && c.types.includes(type) }));
}

export function renderAgreement(content: AgreementContent, type: ProposalType): AgreementDocument {
  const values = placeholderValues(content, type);
  const fill = (text: string) => fillPlaceholders(text, values);
  const blocks = (text: string) => parseBlocks(fill(text));
  const fee = feeBreakdown(content.fee.exGstCents, content.fee.gstRegistered, content.fee.depositBps);
  const studio = content.studio;

  const scopeBlocks: Block[] = [...blocks(content.scopeIntro)];
  for (const s of content.scope) {
    if (!s.heading.trim() && !s.body.trim()) continue;
    if (s.heading.trim()) scopeBlocks.push({ type: "h", text: fill(s.heading.trim()) });
    scopeBlocks.push(...blocks(s.body));
  }

  const sections: DocSection[] = [
    { heading: "Project", blocks: blocks(content.projectText) },
    { heading: "Design Fee", lead: feeHeadline(fee.exGstCents, content.fee.gstRegistered), blocks: blocks(content.feeText) },
    { heading: "Scope of Services", blocks: scopeBlocks },
    { heading: "Deliverables", blocks: blocks(content.deliverables) },
    ...(content.budget.text.trim() ? [{ heading: content.budget.label.trim() || "Budget", blocks: blocks(content.budget.text) }] : []),
  ].filter((s) => s.blocks.length || s.lead);

  const terms = selectedClauses(content.clauses).map((c, i) => ({ number: i + 1, heading: fill(c.heading.trim()), blocks: blocks(c.body) }));

  const client = [values.clientName, content.client.attention.trim() ? `Attention: ${content.client.attention.trim()}` : "", content.client.address.trim() || content.siteAddress.trim(), formatAuPhone(content.client.phone), content.client.email.trim()].filter(Boolean);
  const designer = [values.studioLegalName, studio.abn.trim() ? `ABN ${formatAbn(studio.abn)}` : "", studio.address.trim(), ...studio.contactLines.map((l) => l.trim()), formatAuPhone(studio.phone), studio.email.trim()].filter(Boolean);

  return {
    kind: "agreement",
    title: content.title.trim() || "Interior Design Agreement",
    typeLabel: proposalTypeLabels[type],
    dateText: agreementDateText(content.date),
    client,
    designer: [...new Set(designer)],
    fee: { headline: feeHeadline(fee.exGstCents, content.fee.gstRegistered), exGstCents: fee.exGstCents, gstCents: fee.gstCents, incGstCents: fee.incGstCents, depositBps: content.fee.depositBps, depositCents: fee.depositCents },
    sections,
    terms,
    signatures: { client: values.clientName, studio: values.studioLegalName, signatories: studio.signatories.map((s) => s.trim()).filter(Boolean) },
    footer: [studio.website.trim(), formatAuPhone(studio.phone), studio.email.trim()].filter(Boolean),
  };
}

const blockText = (b: Block) => (b.type === "ul" ? b.items.map((i) => `- ${i}`).join("\n") : b.type === "h" ? b.text.toUpperCase() : b.text);

// The agreement as plain text, kept with the project's documents so it can be searched and read without the PDF.
export function agreementPlainText(doc: AgreementDocument): string {
  const part = (s: DocSection) => [`${s.number ? `${s.number}. ` : ""}${s.heading.toUpperCase()}`, s.lead ?? "", ...s.blocks.map(blockText)].filter(Boolean).join("\n\n");
  return [
    doc.title.toUpperCase(),
    doc.dateText,
    `CLIENT\n${doc.client.join("\n")}`,
    `DESIGNER\n${doc.designer.join("\n")}`,
    ...doc.sections.map(part),
    doc.terms.length ? "TERMS AND CONDITIONS" : "",
    ...doc.terms.map(part),
  ]
    .filter(Boolean)
    .join("\n\n");
}

// What still has to be filled in before a proposal can be sent for signature.
export function missingForSending(content: AgreementContent): string[] {
  const missing: string[] = [];
  if (!content.client.name.trim()) missing.push("the client's name");
  if (!content.client.email.trim()) missing.push("the client's email");
  if (!content.siteAddress.trim()) missing.push("the site address");
  if (content.fee.exGstCents <= 0) missing.push("the design fee");
  if (!content.studio.legalName.trim()) missing.push("your business name, in Proposal Settings");
  if (!content.studio.address.trim()) missing.push("your studio's address, in Proposal Settings");
  return missing;
}

export type StartFacts = {
  clientName: string;
  contactName: string;
  email: string;
  phone: string;
  siteAddress: string;
  rooms: string[];
  budgetCents: number | null;
};

// A fresh proposal for a lead or project, from the studio's settings and what is known about the client.
// depositBps is the finance settings' share, used when Proposal Settings do not set their own.
export function newAgreementContent(input: { settings: ProposalSettings; type: ProposalType; facts: StartFacts; gstRegistered: boolean; depositBps: number; feeCents: number }): AgreementContent {
  const { settings, type, facts } = input;
  const t = settings.types[type];
  return {
    title: "Interior Design Agreement",
    date: "",
    client: { name: facts.clientName, attention: facts.contactName && facts.contactName !== facts.clientName ? facts.contactName : "", address: facts.siteAddress, phone: facts.phone, email: facts.email },
    studio: { ...settings.studio, contactLines: [...settings.studio.contactLines], signatories: [...settings.studio.signatories] },
    siteAddress: facts.siteAddress,
    rooms: [...facts.rooms],
    serviceName: t.serviceName,
    projectText: settings.projectText,
    fee: { exGstCents: input.feeCents, gstRegistered: input.gstRegistered, depositBps: settings.depositBps ?? input.depositBps, balanceBusinessDays: settings.balanceBusinessDays },
    feeText: settings.feeText,
    scopeIntro: t.scopeIntro,
    scope: t.scope.map((s) => ({ ...s })),
    deliverables: t.deliverables,
    budget: { label: t.budgetLabel, cents: facts.budgetCents, text: t.budgetText },
    hourlyRateCents: settings.hourlyRateCents,
    revisionRounds: settings.revisionRounds,
    terms: { ...settings.terms },
    clauses: clausesFromLibrary(settings.clauses, type),
    depositInvoice: true,
  };
}

// Switching a proposal to another type brings in that type's standard scope, deliverables and budget wording.
// Everything else, including the fee and the terms, is kept.
export function withTypeDefaults(content: AgreementContent, settings: ProposalSettings, type: ProposalType): AgreementContent {
  const t = settings.types[type];
  return { ...content, serviceName: t.serviceName, scopeIntro: t.scopeIntro, scope: t.scope.map((s) => ({ ...s })), deliverables: t.deliverables, budget: { ...content.budget, label: t.budgetLabel, text: t.budgetText } };
}
