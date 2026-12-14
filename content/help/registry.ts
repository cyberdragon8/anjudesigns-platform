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
    slug: "projects",
    title: "Projects, Rooms and Stages",
    summary: "Create a project, add its rooms and track it from brief to complete.",
    category: "Projects",
    audience: "studio",
    keywords: ["project", "room", "stage", "brief", "dimensions", "create"],
  },
  {
    slug: "importing-a-document",
    title: "Importing a Proposal or Specification",
    summary: "Upload or paste a client document and let AI draft the project details for you to check.",
    category: "Projects",
    audience: "studio",
    keywords: ["import", "upload", "pdf", "word", "paste", "ai", "extract", "draft", "specification"],
  },
  {
    slug: "budgets-and-margin",
    title: "Budgets, GST and Margin",
    summary: "How the client budget, GST, room budgets and your target margin fit together.",
    category: "Projects",
    audience: "studio",
    keywords: ["budget", "gst", "margin", "trade", "allocate", "profit"],
  },
  {
    slug: "proposals",
    title: "Writing a Client Proposal",
    summary: "Generate a proposal from the project, edit it and download a branded PDF.",
    category: "Projects",
    audience: "studio",
    keywords: ["proposal", "pdf", "generate", "fee", "download", "ai"],
  },
  {
    slug: "inspiration",
    title: "Collecting Inspiration",
    summary: "Add images from links, uploads, Pinterest and AI concepts, and see what AI reads from each one.",
    category: "Inspiration",
    audience: "studio",
    keywords: ["inspiration", "image", "link", "upload", "photo", "concept", "ai", "analyse", "room photo"],
  },
  {
    slug: "pinterest-boards",
    title: "Linking a Pinterest Board",
    summary: "Bring a client's Pinterest board into a project and keep it up to date.",
    category: "Inspiration",
    audience: "studio",
    keywords: ["pinterest", "board", "pins", "sync", "secret", "import"],
  },
  {
    slug: "style-profiles-and-moodboards",
    title: "Style Profiles and Moodboards",
    summary: "Turn inspiration into a written design direction and a moodboard you can show.",
    category: "Inspiration",
    audience: "studio",
    keywords: ["style", "profile", "palette", "colour", "color", "materials", "moodboard", "keywords", "avoid"],
  },
  {
    slug: "suppliers",
    title: "Setting Up Suppliers",
    summary: "Record each trade supplier, their discount, contacts and lead times.",
    category: "Suppliers and Products",
    audience: "studio",
    keywords: ["supplier", "trade", "account", "contact", "lead time", "freight", "order email"],
  },
  {
    slug: "trade-pricing",
    title: "Trade Pricing and Discount Rules",
    summary: "How AnjuStudio works out what each product costs you and what you keep.",
    category: "Suppliers and Products",
    audience: "studio",
    keywords: ["discount", "trade", "price", "margin", "rule", "brand", "category", "retail", "cost"],
  },
  {
    slug: "importing-products",
    title: "Importing Products From a Supplier's Website",
    summary: "Bring products and prices in automatically and keep them up to date.",
    category: "Suppliers and Products",
    audience: "studio",
    keywords: ["import", "scrape", "website", "schedule", "proxy", "login", "portal", "discontinued", "price change", "robots"],
  },
  {
    slug: "price-lists",
    title: "Importing a Price List",
    summary: "Upload a supplier's price list as a CSV file.",
    category: "Suppliers and Products",
    audience: "studio",
    keywords: ["csv", "price list", "spreadsheet", "excel", "upload", "template", "columns"],
  },
  {
    slug: "catalogue",
    title: "Using the Catalogue",
    summary: "Search every supplier's products, add one by hand and set prices.",
    category: "Suppliers and Products",
    audience: "studio",
    keywords: ["catalogue", "catalog", "product", "search", "filter", "add", "price history", "size"],
  },
  {
    slug: "selections",
    title: "Choosing Products for Each Room",
    summary: "List what each room needs, find products that suit the style, and select them.",
    category: "Selections",
    audience: "studio",
    keywords: ["selection", "schedule", "ffe", "item", "option", "find options", "recommend", "style fit", "lock", "suggest"],
  },
  {
    slug: "best-margin-within-budget",
    title: "Best Margin Within Budget",
    summary: "Let AnjuStudio pick the mix of products that earns the most while staying in budget.",
    category: "Selections",
    audience: "studio",
    keywords: ["optimise", "optimize", "margin", "budget", "profit", "best mix", "lock", "style fit", "supplier"],
  },
  {
    slug: "floor-plans",
    title: "Floor Plans",
    summary: "Upload a plan and let AI redraw it, then check and correct walls, doors, windows and scale.",
    category: "Plans and 3D",
    audience: "studio",
    keywords: ["plan", "floor plan", "wall", "door", "window", "scale", "dimension", "draw", "editor", "pdf"],
  },
  {
    slug: "viewing-in-3d",
    title: "Viewing a Plan in 3D",
    summary: "See the plan as a 3D model with selected furniture at true size.",
    category: "Plans and 3D",
    audience: "studio",
    keywords: ["3d", "model", "view", "walk", "furniture", "blocks", "ipad"],
  },
  {
    slug: "renders",
    title: "Room Renders",
    summary: "Make photoreal pictures of a room with its selected products and style.",
    category: "Plans and 3D",
    audience: "studio",
    keywords: ["render", "visualisation", "visualization", "photoreal", "picture", "image", "before", "after", "version", "ai"],
  },
  {
    slug: "clients",
    title: "Clients",
    summary: "Keep client contact details and see their projects.",
    category: "Projects",
    audience: "studio",
    keywords: ["client", "contact", "customer", "email", "phone"],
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
  "/help/[slug]": "getting-started",
  "/sign-in": "signing-in",
  "/projects": "projects",
  "/projects/new": "projects",
  "/projects/[projectId]": "projects",
  "/projects/[projectId]/edit": "projects",
  "/projects/[projectId]/documents/[documentId]": "importing-a-document",
  "/projects/[projectId]/proposal": "proposals",
  "/projects/[projectId]/inspiration": "inspiration",
  "/projects/[projectId]/inspiration/[itemId]": "inspiration",
  "/projects/[projectId]/moodboard": "style-profiles-and-moodboards",
  "/suppliers": "suppliers",
  "/suppliers/new": "suppliers",
  "/suppliers/[supplierId]": "suppliers",
  "/catalogue": "catalogue",
  "/catalogue/new": "catalogue",
  "/catalogue/import": "price-lists",
  "/catalogue/[productId]": "trade-pricing",
  "/projects/[projectId]/schedule": "selections",
  "/projects/[projectId]/renders": "renders",
  "/projects/[projectId]/renders/[renderId]": "renders",
  "/projects/[projectId]/plans": "floor-plans",
  "/projects/[projectId]/plans/[planId]": "floor-plans",
  "/projects/[projectId]/plans/[planId]/view": "viewing-in-3d",
  "/clients": "clients",
  "/clients/new": "clients",
  "/clients/[clientId]": "clients",
};

export function getArticle(slug: string) {
  return helpArticles.find((a) => a.slug === slug);
}

export function articlesFor(role: "studio_admin" | "designer" | "client") {
  return helpArticles.filter((a) => a.audience === "everyone" || (role === "client" ? a.audience === "client" : a.audience === "studio"));
}
