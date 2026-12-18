// The shapes behind proposals: what a designer edits (AgreementContent), what the studio sets once
// (ProposalSettings), and the finished agreement a client reads and signs (AgreementDocument).
// Pure types and constants only, so the database schema, the browser and the tests can all share them.

export const proposalTypes = ["furniture_styling", "interiors_finishes", "full_interior_design"] as const;
export type ProposalType = (typeof proposalTypes)[number];

export const proposalTypeLabels: Record<ProposalType, string> = {
  furniture_styling: "Furniture and Styling",
  interiors_finishes: "Interiors and Finishes",
  full_interior_design: "Full Interior Design",
};

export const isProposalType = (value: unknown): value is ProposalType => typeof value === "string" && (proposalTypes as readonly string[]).includes(value);

export type ScopeSection = { heading: string; body: string };

// One clause of the terms. key ties it back to the studio's clause library, so a studio can see which of its
// standard clauses a proposal uses. Clauses added just for one proposal get a key starting with "custom".
export type Clause = { key: string; heading: string; body: string; enabled: boolean };

export type StudioParty = {
  legalName: string;
  abn: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  // Extra lines under the studio's name, such as each designer's name, mobile and email.
  contactLines: string[];
  // The people who sign for the studio.
  signatories: string[];
};

export type ClientParty = {
  name: string;
  // The person to address, when the client is a couple, a family or a company.
  attention: string;
  address: string;
  phone: string;
  email: string;
};

export type AgreementFee = {
  // The design fee before GST, in cents.
  exGstCents: number;
  // Copied from the studio's finance settings when the proposal is started. GST is 10% when registered.
  gstRegistered: boolean;
  // The deposit due on signing, in basis points (5000 = 50%).
  depositBps: number;
  // How many business days before the project starts the balance is due.
  balanceBusinessDays: number;
};

// Everything a proposal says. Text may hold placeholders such as {clientName}, filled in when it is shown.
// The studio's details are copied in when the proposal is started, so a sent proposal never changes when the
// studio later edits its settings.
export type AgreementContent = {
  title: string;
  // YYYY-MM-DD. Empty until the proposal is sent, then the day it was sent.
  date: string;
  client: ClientParty;
  studio: StudioParty;
  siteAddress: string;
  rooms: string[];
  serviceName: string;
  projectText: string;
  fee: AgreementFee;
  feeText: string;
  scopeIntro: string;
  scope: ScopeSection[];
  deliverables: string;
  budget: { label: string; cents: number | null; text: string };
  hourlyRateCents: number;
  revisionRounds: number;
  clauses: Clause[];
  // Raise the design fee deposit invoice on the project once this is signed.
  depositInvoice: boolean;
};

export type FeeMethod = "per_room" | "percent_of_budget";

export type FeeRules = {
  method: FeeMethod;
  // The fee for each room, by type of proposal, in cents before GST.
  perRoomCents: Record<ProposalType, number>;
  // A share of the client's budget, in basis points (1200 = 12%).
  percentBps: number;
  // Never suggest less than this, in cents before GST.
  minimumCents: number;
  // Suggestions are rounded to the nearest of this, in cents. 5000 rounds to the nearest $50.
  roundToCents: number;
};

// The default wording for each type of proposal.
export type TypeDefaults = {
  serviceName: string;
  scopeIntro: string;
  scope: ScopeSection[];
  deliverables: string;
  budgetLabel: string;
  budgetText: string;
};

// A clause in the studio's library, switched on or off by default for new proposals.
export type LibraryClause = { key: string; heading: string; body: string; enabledByDefault: boolean };

export type ProposalSettings = {
  studio: StudioParty;
  hourlyRateCents: number;
  revisionRounds: number;
  // How long a client has to sign, in days, unless the designer picks another time.
  expiryDays: number;
  feeRules: FeeRules;
  projectText: string;
  feeText: string;
  clauses: LibraryClause[];
  types: Record<ProposalType, TypeDefaults>;
  saved: boolean;
};

// ----- The finished agreement -----

export type Block = { type: "p"; text: string } | { type: "ul"; items: string[] } | { type: "h"; text: string };
// lead is a line shown larger at the top of a section, such as the fee.
export type DocSection = { heading: string; lead?: string; blocks: Block[] };

// The agreement exactly as the client reads and signs it: every placeholder filled, every amount worked out.
// A copy of this is fingerprinted when it is sent, so it must only hold plain text and numbers.
export type AgreementDocument = {
  kind: "agreement";
  title: string;
  typeLabel: string;
  dateText: string;
  client: string[];
  designer: string[];
  fee: { headline: string; exGstCents: number; gstCents: number; incGstCents: number; depositBps: number; depositCents: number };
  sections: DocSection[];
  terms: DocSection[];
  signatures: { client: string; studio: string; signatories: string[] };
  footer: string[];
};
