// Visual how-tos: the top of a help article, made of pictures and one short sentence a step. Written for a Year 8
// reader: everyday words, one idea a step, 15 words or fewer, no em or en dashes. pnpm learn:check enforces it, and
// fails when a step has no picture. Pictures are Learn steps (content/learn/modules.ts), so pnpm learn:capture keeps
// them current, and Show Me runs that Learn step's tour on the real page.
//
// The article's MDX stays as the "More Detail" section, so nothing is lost and every address still works.

export type HowToStep = {
  /** What to do, in one sentence of 15 words or fewer. */
  text: string;
  /** The Learn step whose picture shows it. Its first marker rings the exact button. */
  picture: string;
};

export type HowTo = {
  /** The help article this sits on top of. */
  slug: string;
  /** One sentence: what this is for. */
  purpose: string;
  steps: HowToStep[];
  /** Learn steps for the Show Me tour, in order. Defaults to the pictures' steps. */
  showMe?: string[];
  /** Common problems, one line each. */
  problems: { q: string; a: string }[];
  /** Related articles, shown as picture tiles. */
  related: string[];
};

export const howTos: HowTo[] = [
  {
    slug: "leads",
    purpose: "Keep every enquiry in one place and move it towards a yes.",
    steps: [
      { text: "Open Leads from the menu on the left.", picture: "leads.board" },
      { text: "Click New Lead to add an enquiry by hand.", picture: "leads.new" },
      { text: "Open a lead to see the details and what to do next.", picture: "leads.open" },
      { text: "When the client says yes, start the project from the lead.", picture: "leads.won" },
    ],
    problems: [
      { q: "Where do website enquiries go?", a: "They arrive here as new leads on their own." },
      { q: "The client said no. What now?", a: "Open the lead and click Mark as Lost." },
      { q: "I added the same person twice.", a: "Open the extra lead and mark it as lost." },
    ],
    related: ["proposals", "project-setup", "inbox"],
  },
  {
    slug: "proposals",
    purpose: "Send your fee, scope and terms, and get them signed online.",
    steps: [
      { text: "Open the project, then click Proposal in its menu.", picture: "proposals.proposal" },
      { text: "Open the agreement, check it, then send it to the client.", picture: "proposals.send" },
      { text: "The client reads it and signs online. You see the day they signed.", picture: "proposals.signed" },
      { text: "Set your usual fees and terms once in Proposal Settings.", picture: "proposals.settings" },
    ],
    problems: [
      { q: "The client did not get the email.", a: "Check the address, then send it again." },
      { q: "I need to change the fee after sending.", a: "Make a new version. The old link stops working." },
      { q: "Can the client sign on a phone?", a: "Yes. The signing page works on any phone." },
    ],
    related: ["signatures", "leads", "invoices-and-bills"],
  },
  {
    slug: "project-setup",
    purpose: "Set up a new project in a few short steps.",
    steps: [
      { text: "Click New Project. Pick a lead, a document, or start fresh.", picture: "project-setup.start" },
      { text: "Type the client's name, or pick a client you already have.", picture: "project-setup.client" },
      { text: "Give the project a name, then type the budget.", picture: "project-setup.project" },
      { text: "Tap each room you will design.", picture: "project-setup.rooms" },
      { text: "Write the brief, then click Create Project.", picture: "project-setup.create" },
    ],
    problems: [
      { q: "I stopped halfway. Is it lost?", a: "No. Click Continue beside it on the New Project page." },
      { q: "I do not know the budget yet.", a: "Leave it blank. Add it later from the project." },
    ],
    related: ["projects", "leads", "importing-a-document"],
  },
  {
    slug: "inspiration",
    purpose: "Keep the pictures and ideas for a project in one place.",
    steps: [
      { text: "Open the project, then click Inspiration in its menu.", picture: "inspiration.grid" },
      { text: "Paste a web link, upload a photo, or describe a look.", picture: "inspiration.add" },
      { text: "Drag the best pictures onto the moodboard.", picture: "inspiration.moodboard" },
    ],
    problems: [
      { q: "A link will not add.", a: "Some sites block this. Save the picture and upload it." },
      { q: "Can the client see these?", a: "Only the ones you put in a presentation." },
    ],
    related: ["pinterest-boards", "style-profiles-and-moodboards", "room-schemes"],
  },
  {
    slug: "pinterest-boards",
    purpose: "Bring every pin from a client's Pinterest board into the project.",
    steps: [
      { text: "Open the project, then click Inspiration in its menu.", picture: "inspiration.grid" },
      { text: "Choose Pinterest Board, paste the board link, then click Link Board.", picture: "inspiration.pinterest" },
    ],
    problems: [
      { q: "The board will not link.", a: "The board must be public. Ask the client to change it." },
      { q: "New pins are missing.", a: "New pins come in each night, or click Check for New Pins." },
    ],
    related: ["inspiration", "style-profiles-and-moodboards"],
  },
  {
    slug: "room-schemes",
    purpose: "Get three ways to furnish a room from your suppliers' real products.",
    steps: [
      { text: "Open the room, then click Propose Schemes.", picture: "selections.schemes" },
      { text: "Compare the three schemes and their prices.", picture: "selections.pick" },
      { text: "Click Choose This Scheme. Its pieces go into Selections.", picture: "selections.schedule" },
    ],
    problems: [
      { q: "None of the schemes suit.", a: "Type a few words to steer them, then propose again." },
      { q: "A piece is wrong.", a: "Click Open and Fine Tune, then swap that piece." },
    ],
    related: ["selections", "renders", "catalogue"],
  },
  {
    slug: "selections",
    purpose: "List what each room needs, and choose a product for each piece.",
    steps: [
      { text: "Open the project, then click Selections in its menu.", picture: "selections.schedule" },
      { text: "Click Add Item to put a new piece in a room.", picture: "selections.add" },
      { text: "Watch the figures at the top to stay inside the budget.", picture: "selections.budget" },
    ],
    problems: [
      { q: "An item says Not Chosen.", a: "Click Choose, then pick a product for it." },
      { q: "We are over budget.", a: "Open Budget Tools to find cheaper options." },
      { q: "The client must not see my cost.", a: "They never do. Clients only see client prices." },
    ],
    related: ["room-schemes", "catalogue", "budgets-and-margin"],
  },
  {
    slug: "renders",
    purpose: "Show the client how a room will look before anything is bought.",
    steps: [
      { text: "Open the project, then click Renders in its menu.", picture: "renders.gallery" },
      { text: "Pick a room and a starting point, then make the render.", picture: "renders.new" },
      { text: "Open a render to look closer or make another version.", picture: "renders.share" },
    ],
    problems: [
      { q: "The render looks wrong.", a: "Change one item, or make another version." },
      { q: "How long does it take?", a: "About a minute. You can keep working meanwhile." },
    ],
    related: ["room-schemes", "presentations"],
  },
  {
    slug: "presentations",
    purpose: "Walk the client through your design and collect their approvals.",
    steps: [
      { text: "Open the project, then click Presentations in its menu.", picture: "presentations.list" },
      { text: "Click New Presentation and add the rooms to show.", picture: "presentations.new" },
      { text: "Click Publish to Clients so the client can open it.", picture: "presentations.share" },
      { text: "Client approvals and comments show up here.", picture: "presentations.approvals" },
    ],
    problems: [
      { q: "The client cannot open it.", a: "Check it is published, then send the link again." },
      { q: "I changed something after they approved.", a: "It shows as Changed Since Approval. Ask them again." },
    ],
    related: ["viewing-a-presentation", "one-time-links", "renders"],
  },
  {
    slug: "ordering",
    purpose: "Order approved pieces from each supplier by email.",
    steps: [
      { text: "Open the project, then click Ordering in its menu.", picture: "orders.orders" },
      { text: "Start a request for a supplier, check it, then send it.", picture: "orders.send" },
      { text: "Supplier replies land in Mail, sorted by project.", picture: "orders.mail" },
    ],
    problems: [
      { q: "The supplier replied by phone.", a: "Click Record a Reply You Received Elsewhere." },
      { q: "An item is on back order.", a: "Mark it On Back Order and add the new date." },
    ],
    related: ["delivery-calendar", "receiving", "supplier-deposits"],
  },
  {
    slug: "delivery-calendar",
    purpose: "See when each order will arrive, all in one place.",
    steps: [
      { text: "Click Calendar in the menu on the left.", picture: "orders.calendar" },
      { text: "Open Arriving to see what comes in the next few days.", picture: "orders.arriving" },
    ],
    problems: [
      { q: "A delivery has no date.", a: "Ask the supplier, then add the date to the order." },
      { q: "Can I see this on my phone calendar?", a: "Yes. Create your calendar link and subscribe to it." },
    ],
    related: ["receiving", "ordering"],
  },
  {
    slug: "receiving",
    purpose: "Tick off what arrives, and record any damage.",
    steps: [
      { text: "Click Arriving in the menu on the left.", picture: "orders.arriving" },
      { text: "Click Receive when an item arrives in good shape.", picture: "orders.arriving" },
    ],
    problems: [
      { q: "Something arrived damaged.", a: "Choose Damaged, add photos, and a claim is started." },
      { q: "I ticked the wrong item.", a: "Click Undo straight away." },
    ],
    related: ["delivery-calendar", "ordering"],
  },
  {
    slug: "invoices-and-bills",
    purpose: "Invoice the client and record what you owe suppliers.",
    steps: [
      { text: "Open the project, then click Money in its menu.", picture: "finance.invoices" },
      { text: "Click New Invoice, check the amount, then send it to Xero.", picture: "finance.invoices" },
      { text: "See every invoice and bill for the studio in Finance.", picture: "finance.overview" },
    ],
    problems: [
      { q: "A payment is not showing.", a: "Click Check Xero for Payments." },
      { q: "Xero is not connected.", a: "An admin connects it in Accounting settings." },
    ],
    related: ["finance", "card-payments", "payment-reminders"],
  },
  {
    slug: "finance",
    purpose: "See your profit, your GST and who owes what.",
    steps: [
      { text: "Click Finance in the menu on the left.", picture: "finance.overview" },
      { text: "Pick a month or a quarter to change every figure.", picture: "finance.period" },
    ],
    problems: [
      { q: "A figure looks wrong.", a: "Drafts and voided invoices are not counted." },
      { q: "I need GST for my BAS.", a: "Pick the quarter, then click Download GST CSV." },
    ],
    related: ["cash-flow", "invoices-and-bills", "payment-reminders"],
  },
  {
    slug: "cash-flow",
    purpose: "See the money coming in and going out over the weeks ahead.",
    steps: [
      { text: "Open Finance, then click Cash Flow.", picture: "finance.cash-flow" },
      { text: "Set the date you expect each late payment.", picture: "finance.cash-flow" },
    ],
    problems: [
      { q: "The forecast looks too low.", a: "Add your bank balance so it starts from today." },
    ],
    related: ["finance", "invoices-and-bills"],
  },
  {
    slug: "inbox",
    purpose: "See everything that needs you in one list.",
    steps: [
      { text: "Click the bell at the top of the menu.", picture: "getting-around.inbox" },
      { text: "Open an item to go straight to it.", picture: "getting-around.inbox" },
    ],
    problems: [
      { q: "The number on the bell will not go away.", a: "Click Mark All as Seen." },
    ],
    related: ["getting-started", "search"],
  },
  {
    slug: "catalogue",
    purpose: "Find products from every supplier and add them to a room.",
    steps: [
      { text: "Click Catalogue, then type what you need in the search box.", picture: "catalogue.search" },
      { text: "Use the filters to show one type, price or supplier.", picture: "catalogue.filters" },
      { text: "Paste a product link to add something new.", picture: "catalogue.add-link" },
    ],
    problems: [
      { q: "I cannot find a product.", a: "Try fewer words, or a size like 120cm." },
      { q: "A price looks old.", a: "Open the supplier and click Import Now." },
    ],
    related: ["suppliers", "selections", "add-from-a-link"],
  },
  {
    slug: "suppliers",
    purpose: "Keep each supplier's discount, lead time and order email.",
    steps: [
      { text: "Click Suppliers in the menu on the left.", picture: "catalogue.suppliers" },
      { text: "Open a supplier to change its discount or lead time.", picture: "catalogue.suppliers" },
    ],
    problems: [
      { q: "Orders go to the wrong email.", a: "Open the supplier and fix its order email." },
    ],
    related: ["catalogue", "trade-pricing", "ordering"],
  },
  {
    slug: "team",
    purpose: "Add designers and admins, and see who can do what.",
    steps: [
      { text: "Click Team in the menu on the left.", picture: "team.team" },
      { text: "Type their name and email, pick a role, then invite them.", picture: "team.invite" },
      { text: "See how far each person has come in Learn.", picture: "team.training" },
    ],
    problems: [
      { q: "They did not get the invite.", a: "Click Resend Invite beside their name." },
      { q: "Someone left the studio.", a: "Open them and click Remove From Studio." },
    ],
    related: ["roles-and-permissions", "passkeys"],
  },
  {
    slug: "studio-branding",
    purpose: "Put your logo and colours on everything clients see.",
    steps: [
      { text: "Open Settings, then Branding.", picture: "team.branding" },
      { text: "Upload your logo, pick your colours, then save.", picture: "team.branding" },
    ],
    problems: [
      { q: "My logo looks blurry.", a: "Upload a bigger PNG, at least 600 pixels wide." },
    ],
    related: ["team", "presentations"],
  },
];

export function getHowTo(slug: string) {
  return howTos.find((h) => h.slug === slug);
}
