export type HelpAudience = "studio" | "client" | "everyone";

export type HelpArticle = {
  slug: string;
  title: string;
  summary: string;
  category: string;
  audience: HelpAudience;
  keywords: string[];
};

export const helpArticles: HelpArticle[] = [
  {
    slug: "getting-started",
    title: "Getting Started With AnjuStudio",
    summary: "A short tour of the workspace and where to find things.",
    category: "Basics",
    audience: "studio",
    keywords: ["tour", "overview", "start", "workspace", "dashboard"],
  },
  {
    slug: "signing-in",
    title: "Signing In With an Email Code",
    summary: "How one time codes work and what to do if a code does not arrive.",
    category: "Basics",
    audience: "everyone",
    keywords: ["login", "code", "otp", "password", "email", "expired"],
  },
  {
    slug: "roles-and-permissions",
    title: "Roles and Permissions",
    summary: "What studio admins, designers and clients can each see and do.",
    category: "Your Studio",
    audience: "studio",
    keywords: ["admin", "designer", "client", "access", "team", "margin"],
  },
  {
    slug: "studio-branding",
    title: "Studio Branding",
    summary: "Set the logo and colours used on presentations, proposals and emails.",
    category: "Your Studio",
    audience: "studio",
    keywords: ["logo", "colour", "color", "brand", "theme"],
  },
  {
    slug: "contacting-support",
    title: "Contacting Support",
    summary: "How to send a support request and what to include.",
    category: "Basics",
    audience: "everyone",
    keywords: ["help", "contact", "problem", "bug", "question"],
  },
];

// Every signed-in screen maps to the article that explains it. Checked by tests.
export const routeHelp: Record<string, string> = {
  "/dashboard": "getting-started",
  "/settings/branding": "studio-branding",
  "/help": "getting-started",
  "/help/support": "contacting-support",
  "/sign-in": "signing-in",
};

export function getArticle(slug: string) {
  return helpArticles.find((a) => a.slug === slug);
}

export function articlesFor(role: "studio_admin" | "designer" | "client") {
  return helpArticles.filter((a) => a.audience === "everyone" || (role === "client" ? a.audience === "client" : a.audience === "studio"));
}
