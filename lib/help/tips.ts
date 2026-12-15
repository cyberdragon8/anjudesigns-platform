// Short contextual help shown beside fields and headings. Each key links to a help article.
export const tips = {
  "auth.email": {
    text: "Use the email address your studio invited. We send a one time code there, so there is no password to remember.",
    article: "signing-in",
  },
  "auth.code": {
    text: "The 6 digit code is in the email we just sent. It works once and expires after 10 minutes.",
    article: "signing-in",
  },
  "dashboard.role": {
    text: "Your role decides what you can see and change. Clients never see trade costs or studio margin.",
    article: "roles-and-permissions",
  },
  "branding.primaryColor": {
    text: "The main colour for headings and buttons in presentations, PDFs and emails sent to your clients.",
    article: "studio-branding",
  },
  "branding.accentColor": {
    text: "A highlight colour used sparingly, for example on links and key figures.",
    article: "studio-branding",
  },
  "branding.logo": {
    text: "Your logo appears on client presentations, proposals and emails. A vector file (SVG) gives the sharpest result.",
    article: "studio-branding",
  },
  "support.topic": {
    text: "Picking the closest topic helps us route your request to the right person.",
    article: "contacting-support",
  },
  "support.message": {
    text: "Include what you were trying to do and what happened instead. We attach the page you were on automatically.",
    article: "contacting-support",
  },
  "client.email": {
    text: "Used later to invite the client to view and approve presentations. You can add it when you are ready.",
    article: "clients",
  },
  "project.stage": {
    text: "Where the project is up to, from Brief through to Complete. Change it whenever the project moves on.",
    article: "projects",
  },
  "project.budget": {
    text: "The total the client has to spend on furniture, finishes and fittings for this project.",
    article: "budgets-and-margin",
  },
  "project.gst": {
    text: "Tick this if the client's figure already includes GST. Most household budgets do.",
    article: "budgets-and-margin",
  },
  "project.margin": {
    text: "The share of the budget, before GST, your studio aims to keep after paying suppliers. Clients never see this.",
    article: "budgets-and-margin",
  },
  "project.tradeSpend": {
    text: "The most you can spend with suppliers, before GST, and still reach your target margin.",
    article: "budgets-and-margin",
  },
  "room.budget": {
    text: "How much of the project budget is set aside for this room. Room budgets should add up to the project budget.",
    article: "budgets-and-margin",
  },
  "room.dimensions": {
    text: "Room size in metres, for example 4.2. Used later to check that furniture fits.",
    article: "projects",
  },
  "import.kind": {
    text: "Tell us what the document is so we read it the right way.",
    article: "importing-a-document",
  },
  "import.draft": {
    text: "These details were read from your document by AI. Nothing is saved to the project until you check them and choose Apply.",
    article: "importing-a-document",
  },
  "proposal.notes": {
    text: "Anything you want the proposal to say that is not already in the project, such as your approach or what is excluded.",
    article: "proposals",
  },
  "proposal.fee": {
    text: "Your design fee including GST. Leave it empty to keep fees out of the proposal.",
    article: "proposals",
  },
  "inspiration.room": {
    text: "Tie the image to one room, or leave it on the whole project. Room images shape that room's style profile.",
    article: "inspiration",
  },
  "inspiration.link": {
    text: "Paste the address of a web page. We find the images on it and you choose which to keep.",
    article: "inspiration",
  },
  "inspiration.photo": {
    text: "Photos of the room as it is now are kept apart from inspiration. They record what is there today and are used later for renders.",
    article: "inspiration",
  },
  "inspiration.pinterest": {
    text: "Paste the link to a public Pinterest board. Its most recent pins are imported, and new pins are added each night.",
    article: "pinterest-boards",
  },
  "inspiration.describe": {
    text: "Describe a look in words and AI makes concept images. They are ideas to react to, not real products.",
    article: "inspiration",
  },
  "inspiration.moodboard": {
    text: "The moodboard is the tidy selection you can show a client. Untick to keep an image for reference only.",
    article: "style-profiles-and-moodboards",
  },
  "profile.summary": {
    text: "The design direction in a few sentences. It guides furniture and finish suggestions later.",
    article: "style-profiles-and-moodboards",
  },
  "profile.palette": {
    text: "The colours that define the scheme. Write each on its own line as a hex code followed by a name.",
    article: "style-profiles-and-moodboards",
  },
  "profile.avoid": {
    text: "Styles, colours or materials the client does not want. These are kept out of suggestions.",
    article: "style-profiles-and-moodboards",
  },
} as const;

export type TipKey = keyof typeof tips;
