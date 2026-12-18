import type { LibraryClause, ProposalSettings, ProposalType, StudioParty, TypeDefaults } from "./types";

// The standard wording a new studio starts with, taken from a working interior design agreement. Every piece
// can be changed in Proposal Settings and again on each proposal. Text in braces is filled in from the proposal:
// see placeholderHelp for the full list.

export const blankStudio: StudioParty = { legalName: "", abn: "", address: "", phone: "", email: "", website: "", contactLines: [], signatories: [] };

export const defaultProjectText = `This proposal outlines the interior design services to be provided for the project below.

This agreement is made on {agreementDate} between {clientName} of {siteAddress} (the Client) and {studioLegalName} of {studioAddress} (the Designer) in respect of the {serviceName} of {siteAddress} (the Project).`;

export const defaultFeeText = `A {depositPercent} deposit of the design fee is payable upon signing this agreement. The balance of the design fee is payable {balanceDays} business days prior to commencement of the Project. The design fee is non-refundable.

This agreement commences on the date it is signed and the deposit is received by the Designer.`;

const designDevelopment = (extra: string) => ({
  heading: "Design Development",
  body: `The Designer will:

- Develop the overall interior design concept for the property
- ${extra}
- Provide up to {revisionRounds} rounds of design refinement, in accordance with the Revisions section of this agreement`,
});

const furnitureSection = {
  heading: "Furniture, Art and Styling",
  body: `The Designer will provide furniture and styling design for all areas required to complete the property, including the {roomList}. This includes:

- Full selection of furniture, lighting, rugs, artwork and decorative elements
- Furniture layouts to ensure appropriate scale, circulation and visual balance
- Styling to deliver a cohesive, fully resolved result throughout the property`,
};

const finishesSection = {
  heading: "Interior Finishes and Fixtures",
  body: `The Designer will select and document the interior finishes and fixtures for the {roomList}. This includes:

- Flooring, wall finishes, paint colours, tiles and stone
- Joinery finishes, benchtops and cabinetry hardware
- Tapware, sanitaryware and decorative lighting
- A finishes palette that works as one scheme across the property`,
};

const coordinationSection = (extra: string) => ({
  heading: "Design Coordination and Presentation",
  body: `The Designer will:

- Present selections via schedules, layouts and visual references, such as mood boards and product samples
- ${extra}`,
});

export const defaultTypes: Record<ProposalType, TypeDefaults> = {
  furniture_styling: {
    serviceName: "furniture selection and property styling",
    scopeIntro:
      "The Designer will provide furniture selection and property styling services for the Project. The services are intended to fully resolve the design direction, documentation and selections required prior to procurement, and comprise the following.",
    scope: [designDevelopment("Prepare mood boards and a furniture and styling presentation"), furnitureSection, coordinationSection("Coordinate the design to ensure all elements work cohesively as a single scheme")],
    deliverables: `The Designer will provide the Client with:

- A furniture schedule
- Consolidated design documentation suitable for Client approval and pricing`,
    budgetLabel: "Furniture Budget",
    budgetText: "The proposed amount for the furniture spend is {budget} inclusive of GST.",
  },
  interiors_finishes: {
    serviceName: "interior design and finishes selection",
    scopeIntro:
      "The Designer will provide interior design and finishes selection services for the Project. The services are intended to fully resolve the finishes, fixtures and documentation required before the builder or trades price and install the work, and comprise the following.",
    scope: [designDevelopment("Prepare mood boards and a finishes presentation"), finishesSection, coordinationSection("Coordinate with the Client's builder and trades so the finishes are installed as designed")],
    deliverables: `The Designer will provide the Client with:

- A finishes and fixtures schedule
- Consolidated design documentation suitable for Client approval, pricing and installation`,
    budgetLabel: "Finishes Budget",
    budgetText: "The proposed amount for finishes and fixtures is {budget} inclusive of GST.",
  },
  full_interior_design: {
    serviceName: "interior design and property styling",
    scopeIntro:
      "The Designer will provide interior design and property styling services for the Project. The services are intended to fully resolve the design direction, documentation and selections required prior to procurement, and comprise the following.",
    scope: [
      designDevelopment("Prepare mood boards and a finishes presentation"),
      finishesSection,
      furnitureSection,
      coordinationSection("Coordinate the design, the builder and trades to ensure all elements work cohesively as a single scheme"),
    ],
    deliverables: `The Designer will provide the Client with:

- A finishes and fixtures schedule
- A furniture schedule
- Consolidated design documentation suitable for Client approval and pricing`,
    budgetLabel: "Project Budget",
    budgetText: "The proposed amount for furniture, finishes and fixtures is {budget} inclusive of GST.",
  },
};

const clause = (key: string, heading: string, body: string, enabledByDefault = true): LibraryClause => ({ key, heading, body, enabledByDefault });

export const defaultClauses: LibraryClause[] = [
  clause(
    "fit_out_costs",
    "Fit-out Costs",
    "All product orders are invoiced by the Designer and paid directly to the Designer by the Client. 50% of the agreed fit-out cost is required for placement of orders, with progress payments as required. Final balance payments are due before delivery and installation of goods.",
  ),
  clause("custom_furnishings", "Custom Furnishings", "A 50% deposit is required upon placing the order for custom-made furnishings, with the balance payable before delivery and installation."),
  clause("ownership", "Ownership", "All goods remain the property of the Designer until paid for in full."),
  clause("additional_costs", "Additional Costs", "Any extraordinary costs associated with deliveries or storage are the Client's responsibility."),
  clause("additional_design_work", "Additional Design Work", "Any design work required beyond the original project scope will be charged to the Client at {hourlyRate} per hour."),
  clause("invoices", "Invoices", "The Designer will submit invoices to the Client, which must be paid within seven (7) days of receipt."),
  clause(
    "timeline_and_delays",
    "Project Timeline and Delays",
    `Upon commencement, a project timeline will be established outlining key milestones and completion dates. The Designer will make every effort to adhere to the agreed timeline.

If there are any delays in the project due to circumstances beyond the control of the Designer, including but not limited to delays in the delivery of materials, unforeseen site conditions or Client decisions, the timeline may be adjusted accordingly. The Designer shall not be held liable for any such delays.`,
  ),
  clause(
    "revisions",
    "Revisions",
    "On completion of the design plan, the Designer will present the design plan to the Client. The Designer will incorporate any comments the Client has in a revised design plan within seven (7) days of that meeting and submit the revised design plan to the Client for final approval. This process can be repeated a maximum of {revisionRounds} times. Additional revisions to the design plan, or time spent sourcing and obtaining individual substitutions of hardware, fixtures, furnishings and the like, shall be billed at the Designer's standard hourly rate set out in the Additional Design Work section.",
  ),
  clause(
    "exclusivity",
    "Exclusivity and Non-circumvention",
    `All materials must be procured exclusively through the Designer or their representatives, as detailed in the design plan. Once ordered, items are non-refundable and cannot be substituted or returned. The Client is responsible for all delivery and storage charges and applicable taxes.

If the Client circumvents the Designer in procuring materials, the Designer may suspend services or terminate the agreement, with any fees due for those materials payable by the Client. The Designer's invoice will serve as proof of purchase.`,
  ),
  clause(
    "site_conditions",
    "Site Conditions and Access",
    `The Client is responsible for ensuring that the project site is ready for the commencement of design services, including access to electricity, water and safe working conditions.

The Client must provide the Designer and its subcontractors with reasonable access to the project site during normal working hours and at other mutually agreed times. Any delays caused by the Client's failure to provide access may result in additional charges and an adjustment of the project timeline.`,
  ),
  clause(
    "insurance",
    "Insurance",
    "The Client is responsible for insuring all materials during transport and storage until they are delivered to the project site. The Designer is not responsible for any insurances. The Client is also responsible for insuring personal property on the premises.",
  ),
  clause(
    "supplier_insolvency",
    "Supplier Insolvency",
    `The Designer acts as an agent on behalf of the Client when placing orders for materials, furnishings or custom items. If a supplier or vendor becomes insolvent or is otherwise unable to fulfil an order after the Client has placed an order, paid a deposit or paid in full:

- The Designer shall not be liable for any losses, delays or additional costs incurred due to the supplier's insolvency or inability to fulfil the order.
- The Client acknowledges and agrees that any deposits or payments made towards such orders are made at their own risk. The Designer will make reasonable efforts to assist the Client in recovering deposits or payments made to the insolvent supplier, but is not obliged to reimburse the Client for any amounts lost.
- If a supplier becomes insolvent, the Designer will assist the Client in sourcing alternative suppliers. The Client will be responsible for any additional costs associated with sourcing and procuring materials from alternative suppliers.`,
  ),
  clause("warranties", "Warranties and Guarantees", "The Designer will pass on any manufacturer warranties to the Client. However, the Designer is not responsible for enforcing these warranties."),
  clause("termination", "Termination", "Either party may terminate this agreement at any time, with or without cause. Upon termination, the Client must pay for all services rendered and materials ordered up to the termination date."),
  clause("governing_law", "Governing Law", "This agreement is governed by the laws of Queensland, Australia. Any disputes will be resolved through binding arbitration in Queensland, with each party bearing its own costs."),
  clause(
    "force_majeure",
    "Force Majeure",
    'Neither party will be liable for any failure to perform due to circumstances beyond their control, including natural disasters, government actions or other events deemed "acts of God". The affected party must notify the other party as soon as possible, detailing the nature of the force majeure event and its expected impact on the project. Both parties will then work in good faith to mitigate the impact and resume the project as soon as feasible.',
  ),
  clause(
    "dispute_resolution",
    "Dispute Resolution",
    `If a dispute arises under this agreement that cannot be resolved through good faith negotiation, the parties agree to attempt to resolve the dispute through mediation before proceeding to arbitration or litigation.

If mediation fails, the dispute will be resolved by binding arbitration under the Australian Centre for International Commercial Arbitration (ACICA) rules. The arbitration will take place in Queensland, and the arbitrator's decision will be final and binding on both parties.`,
  ),
  clause(
    "liability",
    "Disclaimers and Limitation of Liability",
    `The Designer is not responsible for verifying contractor licences and is not liable for third party errors, delays or incomplete orders. Services are provided "as is", with no express or implied warranties, including merchantability or fitness for a particular purpose.

Neither party is liable for consequential, special, punitive or indirect damages, including lost profits or revenue. Total liability is limited to the amount paid as the design fee to the Designer under this agreement. This limitation on monetary damages is the sole remedy available.

The Client agrees to indemnify and hold the Designer harmless from any third party claims, losses or damages arising from the negligence or actions of the Client or their contractors.`,
  ),
  clause(
    "confidentiality",
    "Confidentiality",
    `Both parties agree to keep confidential any proprietary or confidential information shared during the project. This includes but is not limited to design plans, pricing and business practices.

The Client agrees not to disclose the terms of this agreement, or any proprietary information received from the Designer, to any third party without prior written consent from the Designer.`,
  ),
  clause(
    "client_responsibilities",
    "Client Responsibilities",
    `The Client agrees to make timely decisions regarding design choices and materials. Delays in decision making may affect the project timeline and could result in additional charges.

The Client is responsible for obtaining any necessary approvals, permits or licences from relevant authorities before the project commences. The Designer will assist in this process but is not responsible for any delays or additional costs incurred due to the lack of necessary approvals.`,
  ),
  clause(
    "health_and_safety",
    "Health and Safety",
    "The Designer will comply with all relevant health and safety regulations during the project. The Client agrees to ensure that the site is safe and complies with work health and safety regulations before work commences.",
  ),
  clause(
    "entire_agreement",
    "Entire Agreement",
    `This agreement, along with any attached exhibits or schedules, constitutes the entire agreement between the parties and supersedes any prior or contemporaneous agreements, whether written or oral, regarding the subject matter of this agreement.

Any amendments to this agreement must be in writing and signed by both parties.`,
  ),
  clause("severability", "Severability", "If a court of competent jurisdiction finds any provision of this agreement invalid or unenforceable, the remaining provisions will continue in full force and effect."),
  clause(
    "waiver",
    "Waiver",
    `Either party's failure to enforce any right or provision of this agreement does not constitute a waiver of future enforcement.

This agreement may be executed in counterparts, each of which will be deemed an original and all of which together will constitute one instrument.`,
  ),
];

export const defaultProposalSettings: ProposalSettings = {
  studio: blankStudio,
  hourlyRateCents: 200_00,
  revisionRounds: 2,
  expiryDays: 14,
  feeRules: {
    method: "per_room",
    perRoomCents: { furniture_styling: 1_500_00, interiors_finishes: 2_500_00, full_interior_design: 3_500_00 },
    percentBps: 1200,
    minimumCents: 3_000_00,
    roundToCents: 50_00,
  },
  projectText: defaultProjectText,
  feeText: defaultFeeText,
  clauses: defaultClauses,
  types: defaultTypes,
  saved: false,
};

// The placeholders a designer can use in any text, with what each becomes.
export const placeholderHelp: { key: string; meaning: string }[] = [
  { key: "clientName", meaning: "The client's name" },
  { key: "attention", meaning: "The person to address" },
  { key: "siteAddress", meaning: "The project address" },
  { key: "studioLegalName", meaning: "Your studio's legal name" },
  { key: "studioAddress", meaning: "Your studio's address" },
  { key: "agreementDate", meaning: "The day the proposal is sent" },
  { key: "serviceName", meaning: "The service, such as furniture selection and property styling" },
  { key: "designFeeExGst", meaning: "The design fee before GST" },
  { key: "designFeeIncGst", meaning: "The design fee including GST" },
  { key: "depositPercent", meaning: "The deposit share, such as 50%" },
  { key: "depositAmount", meaning: "The deposit amount including GST" },
  { key: "balanceDays", meaning: "Business days before the start the balance is due, such as ten (10)" },
  { key: "roomList", meaning: "The rooms, such as Living Room, Dining Room and Main Bedroom" },
  { key: "budget", meaning: "The budget amount" },
  { key: "hourlyRate", meaning: "Your hourly rate for extra work" },
  { key: "revisionRounds", meaning: "Rounds of revisions, such as two (2)" },
];
