import { clauseGroups, type ClauseGroup, type DefaultClause, type LibraryClause, type ProposalSettings, type ProposalType, type StudioParty, type TermValues, type TypeDefaults } from "./types";

// The standard wording a new studio starts with, taken from a working interior design agreement. Every piece
// can be changed in Proposal Settings and again on each proposal. Text in braces is filled in from the proposal:
// see placeholderHelp for the full list.

export const blankStudio: StudioParty = { legalName: "", abn: "", address: "", phone: "", email: "", website: "", contactLines: [], signatories: [] };

export const defaultProjectText = `This proposal outlines the interior design services to be provided for the project below.

This agreement is made on {agreementDate} between {clientName} of {siteAddress} (the Client) and {studioLegalName} of {studioAddress} (the Designer) in respect of the {serviceName} of {siteAddress} (the Project).`;

// The payment terms under the fee. The earlier wording said the fee was non-refundable outright, which the
// Australian Consumer Law does not allow, so studios still using it word for word are moved to this.
export const legacyFeeText = `A {depositPercent} deposit of the design fee is payable upon signing this agreement. The balance of the design fee is payable {balanceDays} business days prior to commencement of the Project. The design fee is non-refundable.

This agreement commences on the date it is signed and the deposit is received by the Designer.`;

export const defaultFeeText = `A {depositPercent} deposit of the design fee is payable on signing this agreement. The balance of the design fee is payable {balanceDays} business days before the Project starts. To the extent the law allows, including the Australian Consumer Law, the design fee is not refundable for Services already performed.

This agreement starts on the date it is signed and the deposit is received by the Designer.`;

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

// The standard terms and conditions. They are a starting point drafted for an interior design studio in Queensland,
// not legal advice: every studio should have its own lawyer review them. Each clause can be edited in Proposal
// Settings and again on each proposal. version goes up whenever the standard wording of a clause changes, so
// studios with their own saved library are told and can accept the new wording or keep theirs.

const all: ProposalType[] = ["furniture_styling", "interiors_finishes", "full_interior_design"];
const goods: ProposalType[] = ["furniture_styling", "full_interior_design"];

type ClauseInput = {
  key: string;
  group: ClauseGroup;
  heading: string;
  summary: string;
  body: string;
  on?: boolean;
  types?: ProposalType[];
  recommended?: boolean;
  version?: number;
  change?: string | null;
};

const clause = (c: ClauseInput): DefaultClause => ({
  key: c.key,
  group: c.group,
  heading: c.heading,
  summary: c.summary,
  body: c.body,
  enabledByDefault: c.on ?? true,
  types: c.types ?? all,
  recommended: c.recommended ?? false,
  version: c.version ?? 1,
  baseVersion: c.version ?? 1,
  change: c.change ?? null,
});

const NEW = "New clause.";

export const defaultClauses: DefaultClause[] = [
  clause({
    key: "definitions",
    group: "General",
    heading: "Definitions",
    summary: "What the main words in the agreement mean. Always shown first.",
    recommended: true,
    change: NEW,
    body: `In this agreement:

- Agreement means this interior design agreement, including the Project, Design Fee, Scope of Services, Deliverables and these terms.
- Business day means a day that is not a Saturday, Sunday or public holiday in Brisbane, Queensland.
- Design Fee means the fee for the Services set out in the Design Fee section.
- Goods means furniture, lighting, artwork, soft furnishings, finishes, fixtures and other items ordered for the Project.
- Services means the design services described in the Scope of Services, and any agreed Variations.
- Supplier means a manufacturer, retailer, workroom, carrier or other business that supplies or delivers Goods.
- Variation means a change to the Services or Goods agreed under the Variations clause.
- Words such as including and for example do not limit the words before them.`,
  }),

  // ----- Fees and Payment -----
  clause({
    key: "gst",
    group: "Fees and Payment",
    heading: "GST",
    summary: "Prices include GST unless marked plus GST, and tax invoices are issued.",
    recommended: true,
    change: NEW,
    body: "Amounts in this agreement and in the Designer's quotes include GST unless they are marked plus GST. Where an amount is marked plus GST, GST is added at the rate in force when the tax invoice is issued. Where the Designer is registered for GST, it will issue a tax invoice for each payment.",
  }),
  clause({
    key: "invoices",
    group: "Fees and Payment",
    heading: "Invoices and Payment Terms",
    summary: "Invoices are paid within the stated number of days.",
    version: 2,
    change: "Now says how invoices are issued and paid, with the number of days set in Proposal Settings.",
    body: "The Designer will issue invoices for the Design Fee, Goods and other amounts as set out in this agreement and in quotes the Client approves. Unless an invoice states a different due date, each invoice must be paid within {paymentDays} days of the invoice date, by the payment methods shown on the invoice or in the client portal.",
  }),
  clause({
    key: "deposits",
    group: "Fees and Payment",
    heading: "Deposits",
    summary: "How deposits are applied, and what happens if an order cannot be placed.",
    change: NEW,
    body: `Deposits paid to the Designer are applied as follows:

- The Design Fee deposit is part of the Design Fee, not an extra charge.
- A deposit for Goods is part of the price of those Goods and is used to place orders with Suppliers.

If an order cannot be placed, or a Supplier cancels it, the Designer will refund any deposit for those Goods that it has not paid to the Supplier, or apply it to replacement Goods if the Client agrees in writing. Amounts already paid to a Supplier are dealt with under the Returns and Change of Mind and Supplier Insolvency clauses.`,
  }),
  clause({
    key: "late_payment",
    group: "Fees and Payment",
    heading: "Late Payment",
    summary: "Interest and a pause in work after written notice, never on amounts disputed in good faith.",
    recommended: true,
    change: NEW,
    body: `If an invoice is not paid by its due date, the Designer may give the Client written notice. If the amount is still unpaid {noticeDays} days after that notice, the Designer may:

- charge interest on the overdue amount at {interestRate}, calculated daily from the due date until it is paid; and
- suspend the Services and the ordering of Goods under the Suspension clause until it is paid.

Interest is not charged on an amount the Client disputes in good faith while the dispute is being resolved under the Dispute Resolution clause.`,
  }),
  clause({
    key: "late_payment_basic",
    group: "Fees and Payment",
    heading: "Late Payment",
    summary: "Used instead of the Late Payment terms with interest, for studios that do not charge interest.",
    on: false,
    change: NEW,
    body: "If an invoice is not paid by its due date, the Designer may give the Client written notice. If the amount is still unpaid {noticeDays} days after that notice, the Designer may suspend the Services and the ordering of Goods under the Suspension clause until it is paid.",
  }),
  clause({
    key: "fit_out_costs",
    group: "Fees and Payment",
    heading: "Product Orders and Payment",
    summary: "Goods are ordered once approved and the deposit is paid, with the balance before delivery.",
    types: goods,
    version: 3,
    change: "Orders are now placed only after approval and the deposit. The deposit share comes from Payment and Delivery in Proposal Settings.",
    body: "Goods are ordered through the Designer once the Client has approved them in writing and paid the deposit shown in the Designer's quote, which is {orderDeposit} of the price of the Goods unless the quote says otherwise. Progress payments may be requested where a Supplier requires them, and will be shown in the quote. The balance for each order is payable before delivery and installation. The Designer will not place an order until the deposit for it has been received.",
  }),
  clause({
    key: "additional_costs",
    group: "Fees and Payment",
    heading: "Additional Costs",
    summary: "Costs outside the Designer's control are passed on at cost, with approval where practical.",
    version: 2,
    change: "Replaces the open ended extraordinary costs wording with examples, at cost, and asking first where practical.",
    body: "Costs that are outside the Designer's control and not included in an approved quote, such as special delivery access, cranes, extra handling, after hours delivery or storage beyond the free storage period, are payable by the Client at cost. Where practical, the Designer will tell the Client about these costs and get the Client's approval before they are incurred.",
  }),

  // ----- Scope and Changes -----
  clause({
    key: "additional_design_work",
    group: "Scope and Changes",
    heading: "Additional Design Work",
    summary: "Work beyond the agreed scope is charged at the hourly rate.",
    body: "Any design work required beyond the original project scope will be charged to the Client at {hourlyRate} per hour.",
  }),
  clause({
    key: "variations",
    group: "Scope and Changes",
    heading: "Variations and Changes to Scope",
    summary: "Changes are agreed in writing and priced before the work goes ahead.",
    recommended: true,
    change: NEW,
    body: "The Client may ask for changes to the Services or Goods at any time, and the Designer may propose changes where they are needed, for example because Goods are discontinued or the site is not as expected. A change becomes a Variation only once both parties agree to it in writing, which includes by email or by approval in the client portal. Before carrying out a Variation, the Designer will tell the Client its effect on the Design Fee, the price of any Goods and the timeline. Extra design time is charged at {hourlyRate} per hour unless a fixed price is agreed for the Variation.",
  }),
  clause({
    key: "revisions",
    group: "Scope and Changes",
    heading: "Revisions",
    summary: "The number of rounds of changes to the design plan included in the fee.",
    body: "On completion of the design plan, the Designer will present the design plan to the Client. The Designer will incorporate any comments the Client has in a revised design plan within seven (7) days of that meeting and submit the revised design plan to the Client for final approval. This process can be repeated a maximum of {revisionRounds} times. Additional revisions to the design plan, or time spent sourcing and obtaining individual substitutions of hardware, fixtures, furnishings and the like, shall be billed at the Designer's standard hourly rate set out in the Additional Design Work section.",
  }),
  clause({
    key: "approvals",
    group: "Scope and Changes",
    heading: "Client Approvals and Sign Off",
    summary: "Approved selections are final, and changing them later is a Variation.",
    recommended: true,
    change: NEW,
    body: "The Designer will present selections, layouts and finishes for the Client's approval in presentations, the client portal, by email or in person. Once the Client approves a selection in writing, including by approving it in the client portal, the Designer may rely on that approval and order the approved Goods. Changing an approved selection is a Variation, and the Client must pay any charge a Supplier makes to cancel or change an order already placed.",
  }),
  clause({
    key: "budgets_estimates",
    group: "Scope and Changes",
    heading: "Budgets and Estimates",
    summary: "Budgets are a guide, not fixed quotes. Prices are confirmed before ordering.",
    recommended: true,
    change: NEW,
    body: "Budgets and estimates given by the Designer, including the budget in this agreement, are a guide to help the Client plan. They are not fixed quotes unless they are stated to be a fixed price. The price of Goods is confirmed in a written quote before they are ordered. Supplier prices, freight, exchange rates for imported Goods and delivery costs can change before an order is placed, and the Designer will tell the Client about any change before ordering. Once the Client has approved a quote and paid the deposit, the price of those Goods will not change unless the Client asks for a change or the Supplier passes on an increase it is entitled to make, in which case the Designer will show the Client the Supplier's notice.",
  }),
  clause({
    key: "timeline_and_delays",
    group: "Scope and Changes",
    heading: "Timeline, Delays and Extensions of Time",
    summary: "A timeline is agreed, and it is extended for delays outside the Designer's control.",
    version: 2,
    change: "Adds extensions of time, notice of delays, and treats delays fairly for both sides instead of excluding the Designer's liability for every delay.",
    body: `Once the Services start, the Designer will prepare a timeline with key milestones and will use reasonable efforts to keep to it. Lead times and delivery dates given by Suppliers are estimates.

If the Services are delayed by something outside the Designer's reasonable control, including Supplier or freight delays, unforeseen site conditions, the work of builders or trades the Client engages, or the Client's late decisions, approvals or payments, the timeline is extended by a reasonable time and the Designer will tell the Client as soon as practical. Neither party is responsible to the other for delay caused by something outside its reasonable control.`,
  }),
  clause({
    key: "client_responsibilities",
    group: "Scope and Changes",
    heading: "Client Responsibilities",
    summary: "Timely decisions, and approvals and permits from authorities.",
    body: `The Client agrees to make timely decisions regarding design choices and materials. Delays in decision making may affect the project timeline and could result in additional charges.

The Client is responsible for obtaining any necessary approvals, permits or licences from relevant authorities before the project commences. The Designer will assist in this process but is not responsible for any delays or additional costs incurred due to the lack of necessary approvals.`,
  }),

  // ----- Procurement -----
  clause({
    key: "exclusivity",
    group: "Procurement",
    heading: "Procurement Through the Designer",
    summary: "Specified Goods are ordered through the Designer. Sourcing time is charged if the Client buys elsewhere.",
    types: goods,
    version: 2,
    change: "Removes the right to end the agreement and the non-refundable wording. Buying elsewhere now only means paying for sourcing time, capped.",
    body: "Goods specified in the Designer's documents are to be ordered through the Designer, as the Design Fee has been set on that basis. If the Client chooses to buy specified Goods elsewhere, the Client should tell the Designer, and the Designer may charge for the time it spent sourcing and specifying those Goods at {hourlyRate} per hour, up to no more than the margin the Designer would reasonably have earned on them. Goods bought elsewhere are not covered by the Designer's ordering, delivery and installation services under this agreement.",
  }),
  clause({
    key: "procurement",
    group: "Procurement",
    heading: "Ordering, Delivery and Inspection",
    summary: "Lead times are estimates, damage is reported within the stated days, and storage costs apply after the free period.",
    types: goods,
    recommended: true,
    change: NEW,
    body: `- The Designer will place orders for approved Goods with Suppliers and tell the Client the estimated lead times. Lead times are Suppliers' estimates and can change.
- The Designer will arrange delivery to the Project address on a date agreed with the Client. The Client must make sure the site is ready and can be reached for delivery and installation.
- The Client, or the Designer where it attends, should check Goods on delivery and report any damage, fault or missing item to the Designer within {damageDays} business days, so the Designer can make a claim with the Supplier or carrier in time. Reporting later does not affect the Client's rights under the Australian Consumer Law, but may make a claim against the carrier harder.
- If the Client cannot take delivery when Goods are ready, the Designer may arrange storage. Storage is free for the first {storageDays} days. After that, storage and extra handling are payable by the Client at cost.`,
  }),
  clause({
    key: "ownership",
    group: "Procurement",
    heading: "Title and Risk",
    summary: "Goods belong to the Client once paid for, and are at the Client's risk once delivered.",
    types: goods,
    version: 2,
    change: "Adds when risk in the Goods passes to the Client.",
    body: "Goods remain the property of the Designer, or of the Supplier where the Supplier keeps ownership, until they are paid for in full. Risk of loss or damage to Goods passes to the Client when they are delivered to the Project address or another place the Client nominates, or when they are placed in storage at the Client's request after the free storage period.",
  }),
  clause({
    key: "custom_furnishings",
    group: "Procurement",
    heading: "Custom and Made to Order Items",
    summary: "Deposits for custom items, cancellation costs once production starts, and natural variation in materials.",
    types: goods,
    version: 3,
    change: "Adds cancellation costs once production starts, natural variation in materials and sizes, and the deposit share from Payment and Delivery.",
    body: "Custom and made to order items, such as upholstery, curtains, blinds, rugs and items made to the Client's sizes or finishes, require a {orderDeposit} deposit when the order is placed, with the balance payable before delivery or installation. Once production has started these items generally cannot be cancelled or changed without cost, and the Client must pay any cancellation or change charge the Supplier makes. Natural materials such as timber, stone, leather, linen and wool vary in colour, grain and texture, so samples are a guide only, and made to order items may vary in size within the Supplier's stated tolerances.",
  }),
  clause({
    key: "returns",
    group: "Procurement",
    heading: "Returns and Change of Mind",
    summary: "Change of mind returns only where the Supplier allows. Faulty Goods are covered by the Australian Consumer Law.",
    types: goods,
    recommended: true,
    change: "New clause. Replaces the earlier wording that ordered items are non-refundable and cannot be returned.",
    body: "Goods are ordered especially for the Client. A return or exchange for change of mind can only be made where the Supplier agrees, and any restocking, freight or handling charge the Supplier makes is payable by the Client. This does not affect the Client's rights under the Australian Consumer Law if Goods are faulty, not as described or not fit for purpose.",
  }),
  clause({
    key: "supplier_insolvency",
    group: "Procurement",
    heading: "Supplier Insolvency",
    summary: "What happens to deposits if a Supplier fails.",
    types: goods,
    version: 2,
    change: "Completes the unfinished sentence, adds refunds of amounts not yet paid on, and keeps the Designer responsible for its own negligence.",
    body: `The Designer orders Goods from Suppliers on the Client's behalf. If a Supplier becomes insolvent or cannot fulfil an order after a deposit or full payment has been made:

- the Designer will tell the Client promptly, use reasonable efforts to recover the amount paid from the Supplier, its administrator or any insurer, and pass on anything it recovers;
- the Designer will help the Client find suitable replacement Goods, with any difference in price agreed with the Client before ordering; and
- the Designer does not have to repay amounts it has already paid to the Supplier in good faith and in line with this agreement, unless the loss was caused by the Designer's negligence or breach, or the law requires otherwise.

Any amount the Designer has received for those Goods but not yet paid to the Supplier will be refunded to the Client or applied to replacement Goods, as the Client chooses.`,
  }),
  clause({
    key: "warranties",
    group: "Procurement",
    heading: "Warranties and Guarantees",
    summary: "Manufacturer warranties are passed on, alongside the consumer guarantees.",
    types: goods,
    version: 2,
    change: "The Designer now helps with warranty claims, and the consumer guarantees are recognised.",
    body: "The Designer will pass on to the Client the benefit of any manufacturer or Supplier warranty for Goods and will help the Client make a warranty claim. Goods also come with guarantees under the Australian Consumer Law that cannot be excluded. The Client should follow the care and maintenance instructions provided, as misuse and fair wear and tear are not covered by warranties.",
  }),
  clause({
    key: "client_items",
    group: "Procurement",
    heading: "Client Supplied Items and Existing Furniture",
    summary: "Items the Client already owns or buys separately are the Client's responsibility.",
    change: NEW,
    body: "Where the design includes items the Client already owns or buys separately, the Client is responsible for their condition, safety, measurements, delivery and installation, unless the Designer agrees in writing to handle them. The Designer may include them in layouts and styling but does not give any warranty about them. The Designer will take reasonable care when handling the Client's items, and is not responsible for damage that was already there or that happens despite reasonable care.",
  }),

  // ----- Site and Third Parties -----
  clause({
    key: "trades",
    group: "Site and Third Parties",
    heading: "Builders, Trades and Third Parties",
    summary: "The Client contracts directly with builders and trades. The Designer does not supervise or certify building work.",
    recommended: true,
    change: NEW,
    body: `Unless this agreement says otherwise, the Client engages and pays any builder, tradesperson, installer or other consultant for the Project directly. The Designer may recommend or coordinate with them, but:

- the Designer is not the builder or project manager, does not supervise building work, and does not certify that work complies with the building code, standards or approvals;
- building, electrical, plumbing, gas and other regulated work must be done by people holding the licence the law requires, and the Client should check licences before engaging them; and
- the Designer is not responsible for the work, delays or defects of people the Client engages, except to the extent they are caused by an error in the Designer's own documents.`,
  }),
  clause({
    key: "site_conditions",
    group: "Site and Third Parties",
    heading: "Site Conditions and Access",
    summary: "The site is ready and accessible during working hours.",
    body: `The Client is responsible for ensuring that the project site is ready for the commencement of design services, including access to electricity, water and safe working conditions.

The Client must provide the Designer and its subcontractors with reasonable access to the project site during normal working hours and at other mutually agreed times. Any delays caused by the Client's failure to provide access may result in additional charges and an adjustment of the project timeline.`,
  }),
  clause({
    key: "health_and_safety",
    group: "Site and Third Parties",
    heading: "Work Health and Safety",
    summary: "Both parties follow safety law. Known hazards are disclosed and unsafe visits can be postponed.",
    version: 2,
    change: "Adds disclosure of known hazards and the right to postpone when the site is unsafe.",
    body: "Each party will comply with the Work Health and Safety Act 2011 (Qld) and other safety laws that apply to it. The Client must tell the Designer about any known hazards at the site, such as asbestos, unsafe structures, animals or building work under way, and give the Designer safe access. The Designer may postpone a site visit, delivery or installation if the site is not safe, and the timeline is extended accordingly.",
  }),

  // ----- Design and Ownership -----
  clause({
    key: "drawings",
    group: "Design and Ownership",
    heading: "Drawings, Renders and Visualisations",
    summary: "Drawings and renders, including computer generated visualisations, are indicative and not for construction. Measure on site.",
    recommended: true,
    // The client reads this wording, so it describes the pictures and never how they are made.
    version: 2,
    change: "Now says computer generated visualisations, in place of naming how the images are made.",
    body: "Drawings, layouts, mood boards, renders and computer generated visualisations prepared by the Designer show the intended look and arrangement. They are indicative only, are not to scale unless stated, and are not construction drawings. Colours, materials and lighting can look different in real life. Measurements must be checked on site by the Client's builder or installer before any work, fabrication or ordering that relies on them, and the Designer is not responsible for errors that a reasonable site check would have found.",
  }),
  clause({
    key: "intellectual_property",
    group: "Design and Ownership",
    heading: "Intellectual Property",
    summary: "The Designer keeps copyright. The Client can use the designs for this project once paid.",
    recommended: true,
    change: NEW,
    body: "The Designer keeps the copyright and other intellectual property in its designs, drawings, renders, documents and schedules. Once the Client has paid all amounts due under this agreement, the Client has a non-exclusive licence to use them for the Project at the Project address, including to have the Goods installed and the work carried out. The Client must not use them for another property, or publish them, without the Designer's written consent. The Client keeps ownership of photos, plans and other material it gives the Designer, and allows the Designer to use them for the Project.",
  }),
  clause({
    key: "photography",
    group: "Design and Ownership",
    heading: "Photography and Portfolio",
    summary: "The finished project may be photographed and shown, without the address or names, unless the Client opts out.",
    change: NEW,
    body: "By arrangement with the Client, the Designer may photograph or film the completed Project and use the images in its portfolio, website, social media, award entries and publications. The Designer will not publish the Project address, the Client's name, or images of people or personal items that identify the Client, without the Client's written consent. The Client may opt out of photography or publication by telling the Designer in writing at any time before publication, and may ask the Designer to remove an image from its own website and social media after publication.",
  }),
  clause({
    key: "confidentiality",
    group: "Design and Ownership",
    heading: "Confidentiality",
    summary: "Both parties keep each other's confidential information private, with sensible exceptions.",
    version: 2,
    change: "Now applies equally to both parties, with the usual exceptions, instead of stopping only the Client from discussing the agreement.",
    body: "Each party will keep confidential the other party's confidential information shared during the Project, including the Client's personal and property details and the Designer's pricing, Supplier terms and unpublished designs. This does not apply to information that is already public, that a party must disclose by law, or that is shared with professional advisers, or with Suppliers, trades and consultants who need it for the Project and are told it is confidential.",
  }),
  clause({
    key: "privacy",
    group: "Design and Ownership",
    heading: "Privacy",
    summary: "How the Client's personal information is collected, used for the project and portal, and shared.",
    recommended: true,
    change: NEW,
    body: "The Designer collects personal information about the Client to provide the Services, manage the Project and the client portal, process payments and keep records. It shares that information only as needed for the Project, such as with Suppliers, carriers, builders and trades, and with its accounting, payment and technology providers, or where the law requires. The Designer handles personal information in line with its privacy policy and, where they apply to it, the Australian Privacy Principles. The Client may ask to see or correct the personal information the Designer holds about them.",
  }),

  // ----- Risk and Liability -----
  clause({
    key: "consumer_law",
    group: "Risk and Liability",
    heading: "Australian Consumer Law",
    summary: "Nothing in the agreement takes away the Client's rights under the Australian Consumer Law.",
    recommended: true,
    change: NEW,
    body: "Nothing in this agreement excludes, restricts or modifies any right or remedy, or any guarantee, warranty or other term, that the Australian Consumer Law or any other law gives the Client and that cannot lawfully be excluded, restricted or modified. Where this agreement says that an amount is not refundable or that liability is limited, that applies only to the extent the law allows.",
  }),
  clause({
    key: "liability",
    group: "Risk and Liability",
    heading: "Liability and Indemnity",
    summary: "Due care and skill, a cap tied to the fee where the law allows, and each side responsible for its own fault.",
    recommended: true,
    version: 2,
    change: "Removes the as is disclaimer and the one sided indemnity. Services are provided with due care and skill, the cap applies only where the law allows, and responsibility is shared by fault.",
    body: `The Designer will provide the Services with due care and skill and within a reasonable time.

Subject to the Australian Consumer Law clause:

- where the Services or Goods are not of a kind ordinarily acquired for personal, domestic or household use, the Designer's liability for failing to meet a consumer guarantee is limited, at the Designer's choice, to supplying the Services or Goods again or paying the cost of having them supplied again;
- neither party is liable to the other for loss of profit, loss of opportunity or indirect or consequential loss; and
- the Designer's total liability arising out of this agreement is limited to the Design Fee paid or payable under it.

These limits do not apply to liability for death or personal injury, fraud or wilful misconduct, or to anything else that the law does not allow to be limited.

Each party is responsible for loss caused by its own negligence or breach of this agreement. Each party will compensate the other for claims by third parties to the extent they are caused by its negligence or breach, or for the Client, by the negligence of builders and trades the Client engages. The amount payable is reduced to the extent the other party contributed to the loss.`,
  }),
  clause({
    key: "insurance",
    group: "Risk and Liability",
    heading: "Insurance",
    summary: "Each party insures its own risks. The Client insures Goods once they are at the Client's risk.",
    version: 2,
    change: "Fixes the wording (insuring, not ensuring) and ties the Client's insurance to when risk passes.",
    body: "Each party is responsible for its own insurance. The Client should insure the Goods from the time risk passes to the Client under the Title and Risk clause, and insure the home and contents at the Project address. If the Client asks, the Designer may arrange transit insurance for valuable Goods at the Client's cost.",
  }),
  clause({
    key: "force_majeure",
    group: "Risk and Liability",
    heading: "Force Majeure",
    summary: "Events outside either party's control, with a right to end the agreement after a long delay.",
    version: 2,
    change: "Adds the right for either party to end the agreement if an event stops the Project for more than 60 days.",
    body: "Neither party is liable for failing to do, or being late in doing, something under this agreement, other than paying money already due, because of an event outside its reasonable control, such as natural disaster, extreme weather, pandemic, government action, industrial action or major supply or freight disruption. The affected party must tell the other as soon as practical and take reasonable steps to reduce the effect. If the event stops the Project for more than sixty (60) days, either party may end this agreement by written notice, and the Ending This Agreement clause applies to what is payable.",
  }),

  // ----- Ending the Agreement -----
  clause({
    key: "suspension",
    group: "Ending the Agreement",
    heading: "Suspension",
    summary: "Work can be paused for unpaid amounts after notice, or at the Client's request.",
    change: NEW,
    body: "The Designer may suspend the Services and the ordering of Goods by written notice if an amount is still unpaid {noticeDays} days after a notice under the Late Payment clause, or if the site is not safe. The Designer will start again within a reasonable time after the reason for the suspension is resolved, and the timeline is extended accordingly. The Client may ask the Designer to pause the Services by written notice, and the parties will agree the effect on the timeline and any costs of pausing and starting again.",
  }),
  clause({
    key: "termination",
    group: "Ending the Agreement",
    heading: "Ending This Agreement",
    summary: "Either party can end it on notice, paying for work done and committed orders, with refunds of the rest.",
    recommended: true,
    version: 2,
    change: "Adds notice periods, a chance to fix a breach, a fair calculation of what is payable, and refunds of amounts paid in advance.",
    body: `Either party may end this agreement at any time by giving the other {noticeDays} days' written notice.

Either party may end this agreement straight away by written notice if the other party seriously breaches it and does not fix the breach within {noticeDays} days after being asked in writing to do so, or if the other party becomes insolvent.

When this agreement ends for any reason:

- the Client must pay for the Services performed up to the end date, calculated as the share of the Design Fee for the work completed or at {hourlyRate} per hour, whichever is less, and for Goods already ordered that cannot be cancelled, together with any cancellation charges Suppliers make;
- the Designer must refund any amount paid that is more than what is payable under this clause, and give the Client the documents and Goods that have been paid for; and
- the clauses on payment, intellectual property, confidentiality, privacy, liability and disputes continue to apply.`,
  }),
  clause({
    key: "cooling_off",
    group: "Ending the Agreement",
    heading: "Change of Mind Before Work Starts",
    summary: "Optional. Switch on only if the studio really offers a full refund in the first days.",
    on: false,
    change: NEW,
    body: "If the Client tells the Designer in writing within five (5) business days after signing this agreement, and before the Designer has started the Services, that the Client no longer wishes to go ahead, the Designer will refund the Design Fee deposit in full.",
  }),

  // ----- General -----
  clause({
    key: "dispute_resolution",
    group: "General",
    heading: "Dispute Resolution",
    summary: "Talk first, then mediation, then the courts of Queensland. No compulsory arbitration.",
    recommended: true,
    version: 2,
    change: "One clear path: negotiation, then mediation, then the courts. Compulsory arbitration under the ACICA rules is now an optional clause that is off.",
    body: `If a dispute arises under this agreement:

- the party raising it will give the other written notice describing the dispute, and the parties will meet or talk within ten (10) business days and try in good faith to resolve it;
- if it is not resolved within twenty (20) business days after the notice, either party may refer it to mediation by a mediator the parties agree on or, if they cannot agree, one appointed by the President of the Queensland Law Society or by Resolution Institute, with the mediator's fees shared equally; and
- if it is not resolved within twenty (20) business days after the mediator is appointed, either party may start proceedings in a court or tribunal.

Nothing in this clause stops a party seeking urgent orders from a court, or the Client contacting the Office of Fair Trading or applying to the Queensland Civil and Administrative Tribunal.`,
  }),
  clause({
    key: "arbitration",
    group: "General",
    heading: "Arbitration by Agreement",
    summary: "Optional. Arbitration only if both parties agree after a dispute arises.",
    on: false,
    change: NEW,
    body: "Instead of court proceedings under the Dispute Resolution clause, the parties may agree in writing, after a dispute has arisen, to have it decided by arbitration in Brisbane under the Resolution Institute Arbitration Rules. Arbitration is used only if both parties agree to it at that time.",
  }),
  clause({
    key: "governing_law",
    group: "General",
    heading: "Governing Law",
    summary: "Queensland law applies, in the courts and tribunals of Queensland.",
    version: 2,
    change: "Removes the binding arbitration wording that contradicted Dispute Resolution.",
    body: "This agreement is governed by the laws of Queensland, Australia. The parties submit to the courts and tribunals of Queensland and the courts that can hear appeals from them.",
  }),
  clause({
    key: "electronic",
    group: "General",
    heading: "Electronic Signing and Communications",
    summary: "The agreement can be signed online, and notices and invoices can be sent by email or the portal.",
    change: NEW,
    body: "This agreement may be signed electronically, including by typing a name and accepting the terms online, as allowed by the Electronic Transactions (Queensland) Act 2001, and a signature made that way is as binding as a handwritten one. The parties agree to receive notices, invoices and documents by email and through the client portal. Both parties can keep a copy of the signed agreement.",
  }),
  clause({
    key: "notices",
    group: "General",
    heading: "Notices",
    summary: "Notices are in writing, by email, and when they count as received.",
    change: NEW,
    body: "Notices under this agreement must be in writing and sent by email to the other party's email address in this agreement, or another address it gives for notices. An email notice is received when it is sent, unless the sender receives a message that it was not delivered. A notice sent after 5 pm, or on a day that is not a business day, is received on the next business day.",
  }),
  clause({
    key: "non_solicitation",
    group: "General",
    heading: "Non-solicitation of Staff",
    summary: "Optional. The Client does not offer work to the Designer's staff for six months.",
    on: false,
    change: NEW,
    body: "While this agreement is in force and for six (6) months after it ends, the Client will not directly offer employment or engagement to a member of the Designer's staff who worked on the Project, without the Designer's written consent. This does not stop anyone answering a public job advertisement.",
  }),
  clause({
    key: "assignment",
    group: "General",
    heading: "Assignment and Subcontracting",
    summary: "Neither party transfers the agreement without consent. The Designer stays responsible for subcontractors.",
    change: NEW,
    body: "Neither party may transfer its rights under this agreement without the other's written consent, which will not be unreasonably refused. The Designer may use subcontractors, such as drafters, stylists, installers and carriers, to help provide the Services, and remains responsible for their work as if it were its own.",
  }),
  clause({
    key: "entire_agreement",
    group: "General",
    heading: "Entire Agreement",
    summary: "This is the whole agreement, and changes must be in writing.",
    body: `This agreement, along with any attached exhibits or schedules, constitutes the entire agreement between the parties and supersedes any prior or contemporaneous agreements, whether written or oral, regarding the subject matter of this agreement.

Any amendments to this agreement must be in writing and signed by both parties.`,
  }),
  clause({
    key: "severability",
    group: "General",
    heading: "Severability",
    summary: "If one part is invalid, the rest still applies.",
    body: "If a court of competent jurisdiction finds any provision of this agreement invalid or unenforceable, the remaining provisions will continue in full force and effect.",
  }),
  clause({
    key: "waiver",
    group: "General",
    heading: "Waiver and Counterparts",
    summary: "Not enforcing a right once does not give it up, and the agreement can be signed in copies.",
    body: `Either party's failure to enforce any right or provision of this agreement does not constitute a waiver of future enforcement.

This agreement may be executed in counterparts, each of which will be deemed an original and all of which together will constitute one instrument.`,
  }),
];

// Clauses in the order they appear in an agreement: Definitions first, then by group, keeping the order within each
// group.
export function orderClauses<T extends { key: string; group: string }>(list: T[]): T[] {
  const rank = (c: T) => (c.key === "definitions" ? -1 : Math.max(0, (clauseGroups as readonly string[]).indexOf(c.group)));
  return list.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map(({ c }) => c);
}

export const defaultClauseByKey = new Map(defaultClauses.map((c) => [c.key, c]));

// A library clause from the standard one, as a studio's settings hold it.
export const libraryClause = (c: DefaultClause): LibraryClause => ({
  key: c.key,
  heading: c.heading,
  summary: c.summary,
  body: c.body,
  group: c.group,
  enabledByDefault: c.enabledByDefault,
  types: [...c.types],
  recommended: c.recommended,
  baseVersion: c.version,
});

export const defaultTerms: TermValues = { paymentDays: 7, interestRateBps: 1000, damageReportDays: 2, storageDays: 14, noticeDays: 14, orderDepositBps: 5000 };

export const defaultProposalSettings: ProposalSettings = {
  studio: blankStudio,
  hourlyRateCents: 200_00,
  revisionRounds: 2,
  expiryDays: 14,
  feeRules: {
    method: "per_room",
    perRoomCents: { furniture_styling: 1_500_00, interiors_finishes: 2_500_00, full_interior_design: 3_500_00 },
    percentBps: 1200,
    fixedCents: 5_000_00,
    minimumCents: 3_000_00,
    roundToCents: 50_00,
  },
  projectText: defaultProjectText,
  feeText: defaultFeeText,
  clauses: defaultClauses.map(libraryClause),
  removedClauseKeys: [],
  clauseNotices: [],
  feeTextNeedsReview: false,
  terms: defaultTerms,
  depositBps: null,
  balanceBusinessDays: 10,
  sending: { message: "", reminderDays: 3 },
  setup: { fees: false, payment: false, types: false, terms: false },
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
  { key: "paymentDays", meaning: "Days to pay an invoice, such as seven (7)" },
  { key: "interestRate", meaning: "Interest on overdue amounts, such as 10% a year" },
  { key: "damageDays", meaning: "Business days to report damage on delivery, such as two (2)" },
  { key: "storageDays", meaning: "Days of free storage, such as fourteen (14)" },
  { key: "noticeDays", meaning: "Days of written notice, such as fourteen (14)" },
  { key: "orderDeposit", meaning: "The deposit to place orders, such as 50%" },
];
