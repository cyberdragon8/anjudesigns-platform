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
} as const;

export type TipKey = keyof typeof tips;
