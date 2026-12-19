# Routes

Every page route and API route, what it is for and who can reach it. For what each page says in the browser tab, to search engines and in a shared link, see [Page Titles and Metadata](metadata.md). Derived from the `app/` folder. When a route is added, add it here.

Roles are Studio admin, Designer and Client. "Studio admin, designer" means the route needs a permission both studio roles hold. A platform `super_admin` passes every permission check. See [Authorisation](../architecture/authorisation.md) for the role by permission matrix and [Request Flow](../architecture/request-flow.md) for how a request is checked.

Route groups in brackets, such as `(app)` and `(auth)`, organise files and do not appear in the address.

## Page Routes

### Public and Sign In

No session needed. On the production hosts, `proxy.ts` sends app paths requested on the root or `www.` host to the `app.` host.

| Route | Screen Title | Purpose | Who Can Access | File |
|---|---|---|---|---|
| `/` | Studio Anju: The Interior Design Studio Platform | Holding page for the public site, with a Sign In link | Anyone | `app/page.tsx` |
| `/sign-in` | Sign In | Sign in with an email code or a passkey | Anyone | `app/(auth)/sign-in/page.tsx` |
| `/privacy` | Privacy Policy | Privacy policy | Anyone | `app/privacy/page.tsx` |
| `/terms` | Terms of Use | Terms of use | Anyone | `app/terms/page.tsx` |

### Client Facing Without the App Shell

These pages sit outside the `(app)` route group, so they have no side menu. Access is decided by `lib/presentations/access.ts` or by a signing token, not by `proxy.ts`.

| Route | Screen Title | Purpose | Who Can Access | File |
|---|---|---|---|---|
| `/present/[token]` | Your Presentation | Landing page for a one time presentation link. Pressing Open spends the link | Anyone holding an unused, unexpired link | `app/present/[token]/page.tsx` |
| `/present/view/[presentationId]` | Presentation | The presentation itself, full screen | Studio team of the owning studio (preview), an invited client of the project, or a guest with a presentation session cookie | `app/present/view/[presentationId]/page.tsx` |
| `/present/live` | Follow a Live Presentation | Enter a join code to follow a live presentation | Anyone. Joining still needs access to the presentation | `app/present/live/page.tsx` |
| `/present/live/[sessionId]` | Live Presentation | Follow a live presentation, kept in step with the presenter | A viewer allowed to see that presentation | `app/present/live/[sessionId]/page.tsx` |
| `/sign/[token]` | A Document to Sign | Read and sign, or decline, a document from an emailed link | Anyone holding a valid signing link | `app/sign/[token]/page.tsx` |

### Workspace

Inside the `(app)` route group. Every page needs a session. `proxy.ts` redirects to `/sign-in` when no session cookie is present, and each page then checks the real session and permission on the server.

| Route | Screen Title | Purpose | Who Can Access | File |
|---|---|---|---|---|
| `/dashboard` | Dashboard | Studio dashboard. A client sees their project home here instead | Any signed in person | `app/(app)/dashboard/page.tsx` |
| `/inbox` | Inbox | Needs You feed across the studio's projects | Studio admin, designer | `app/(app)/inbox/page.tsx` |
| `/projects` | Projects | Project list | Studio admin, designer | `app/(app)/projects/page.tsx` |
| `/projects/new` | New Project | Create a project by hand or from a document | Studio admin, designer | `app/(app)/projects/new/page.tsx` |
| `/clients` | Clients | Client list | Studio admin, designer | `app/(app)/clients/page.tsx` |
| `/clients/new` | Add Client | Add a client | Studio admin, designer | `app/(app)/clients/new/page.tsx` |
| `/clients/[clientId]` | Client | A client's details and projects | Studio admin, designer | `app/(app)/clients/[clientId]/page.tsx` |
| `/catalogue` | Catalogue | Browse and search products | Studio admin, designer | `app/(app)/catalogue/page.tsx` |
| `/catalogue/new` | Add Product | Add a product by hand | Studio admin, designer | `app/(app)/catalogue/new/page.tsx` |
| `/catalogue/import` | Import a Price List | Import a CSV price list | Studio admin, designer | `app/(app)/catalogue/import/page.tsx` |
| `/catalogue/[productId]` | Product | A product, its variants, prices and price history | Studio admin, designer | `app/(app)/catalogue/[productId]/page.tsx` |
| `/suppliers` | Suppliers | Supplier list | Studio admin, designer | `app/(app)/suppliers/page.tsx` |
| `/suppliers/new` | Add Supplier | Add a supplier | Studio admin, designer | `app/(app)/suppliers/new/page.tsx` |
| `/suppliers/[supplierId]` | Supplier | A supplier: details, discount rules, trade login, import settings and history | Studio admin, designer | `app/(app)/suppliers/[supplierId]/page.tsx` |
| `/finishes` | Finishes | Finishes library | Studio admin, designer | `app/(app)/finishes/page.tsx` |
| `/finishes/samples` | Samples | Sample requests board | Studio admin, designer | `app/(app)/finishes/samples/page.tsx` |
| `/finance` | Finance | Studio finance: project profit and loss, GST and BAS guide, ageing, payments | Studio admin, designer (`projects.view_costs`) | `app/(app)/finance/page.tsx` |
| `/settings/team` | Team | Team list, invitations, roles and sign in activity | Studio admin | `app/(app)/settings/team/page.tsx` |
| `/settings/team/[userId]` | Team Member | One team member: role, devices, sign in history, passkeys | Studio admin | `app/(app)/settings/team/[userId]/page.tsx` |
| `/settings/branding` | Studio Branding | Logos and colours | Studio admin | `app/(app)/settings/branding/page.tsx` |
| `/settings/accounting` | Accounting | Xero connection, account mapping, card payments, finance settings | Studio admin | `app/(app)/settings/accounting/page.tsx` |
| `/settings/security` | Security | Your own passkeys, devices and sign in history | Any signed in person | `app/(app)/settings/security/page.tsx` |
| `/help` | Help Centre | Help centre home and search | Any signed in person. Clients see client articles only | `app/(app)/help/page.tsx` |
| `/help/[slug]` | The article's title | A help article | Any signed in person. Studio articles are Not Found for clients | `app/(app)/help/[slug]/page.tsx` |
| `/help/support` | Contact Support | Contact support form | Any signed in person | `app/(app)/help/support/page.tsx` |

### Project Workspace

Every page under `/projects/[projectId]` loads the project through `loadProject` in `lib/projects/load.ts`. That requires `projects.manage` and a project in the caller's studio, otherwise Not Found. Clients never reach these pages. The shared layout draws the header and tabs. The Ordering and Money tabs show only with `projects.view_costs`.

| Route | Screen Title | Purpose | Who Can Access | File |
|---|---|---|---|---|
| `/projects/[projectId]` | Project | Overview: next step, rooms, spend and stage | Studio admin, designer | `app/(app)/projects/[projectId]/page.tsx` |
| `/projects/[projectId]/edit` | Edit Project | Edit project details, budget and client pricing | Studio admin, designer | `app/(app)/projects/[projectId]/edit/page.tsx` |
| `/projects/[projectId]/rooms` | Rooms | Rooms and their budgets | Studio admin, designer | `app/(app)/projects/[projectId]/rooms/page.tsx` |
| `/projects/[projectId]/rooms/[roomId]/schemes` | Room Schemes | Three AI schemes for a room, side by side | Studio admin, designer | `app/(app)/projects/[projectId]/rooms/[roomId]/schemes/page.tsx` |
| `/projects/[projectId]/schemes/[schemeId]` | Scheme | Fine tune one scheme: swap, lock, re-pick, choose | Studio admin, designer | `app/(app)/projects/[projectId]/schemes/[schemeId]/page.tsx` |
| `/projects/[projectId]/schedule` | Selections | Selections: items, options, budget and margin | Studio admin, designer | `app/(app)/projects/[projectId]/schedule/page.tsx` |
| `/projects/[projectId]/inspiration` | Inspiration | Inspiration images, Pinterest boards and the style profile | Studio admin, designer | `app/(app)/projects/[projectId]/inspiration/page.tsx` |
| `/projects/[projectId]/inspiration/[itemId]` | Inspiration Image | One inspiration image and its analysis | Studio admin, designer | `app/(app)/projects/[projectId]/inspiration/[itemId]/page.tsx` |
| `/projects/[projectId]/moodboard` | Moodboard | Moodboard editor | Studio admin, designer | `app/(app)/projects/[projectId]/moodboard/page.tsx` |
| `/projects/[projectId]/plans` | Floor Plans | Floor plan list and upload | Studio admin, designer | `app/(app)/projects/[projectId]/plans/page.tsx` |
| `/projects/[projectId]/plans/[planId]` | Floor Plan | Floor plan editor | Studio admin, designer | `app/(app)/projects/[projectId]/plans/[planId]/page.tsx` |
| `/projects/[projectId]/plans/[planId]/view` | 3D View | 3D view of a plan | Studio admin, designer | `app/(app)/projects/[projectId]/plans/[planId]/view/page.tsx` |
| `/projects/[projectId]/renders` | Renders | Render list and new render form | Studio admin, designer | `app/(app)/projects/[projectId]/renders/page.tsx` |
| `/projects/[projectId]/renders/[renderId]` | Render | One render, its versions and single item changes | Studio admin, designer | `app/(app)/projects/[projectId]/renders/[renderId]/page.tsx` |
| `/projects/[projectId]/presentations` | Presentations | Presentation list | Studio admin, designer | `app/(app)/projects/[projectId]/presentations/page.tsx` |
| `/projects/[projectId]/presentations/[presentationId]` | Presentation | Presentation builder, client access, links and responses | Studio admin, designer | `app/(app)/projects/[projectId]/presentations/[presentationId]/page.tsx` |
| `/projects/[projectId]/proposal` | Proposal | Write, edit and send the client proposal | Studio admin, designer | `app/(app)/projects/[projectId]/proposal/page.tsx` |
| `/projects/[projectId]/orders` | Ordering | Ordering: selections grouped by supplier, requests and purchase orders | Studio admin, designer | `app/(app)/projects/[projectId]/orders/page.tsx` |
| `/projects/[projectId]/orders/[requestId]` | Supplier Request | One supplier request: email, lines, replies | Studio admin, designer | `app/(app)/projects/[projectId]/orders/[requestId]/page.tsx` |
| `/projects/[projectId]/money` | Invoices and Bills | Invoices, bills, payments and project profit and loss | Studio admin, designer | `app/(app)/projects/[projectId]/money/page.tsx` |
| `/projects/[projectId]/messages` | Messages | Conversation with the client | Studio admin, designer | `app/(app)/projects/[projectId]/messages/page.tsx` |
| `/projects/[projectId]/activity` | Activity | What has happened on the project | Studio admin, designer | `app/(app)/projects/[projectId]/activity/page.tsx` |
| `/projects/[projectId]/visits` | Site Visits | Site visit list | Studio admin, designer | `app/(app)/projects/[projectId]/visits/page.tsx` |
| `/projects/[projectId]/visit/[visitId]` | Site Visit | Capture and review one site visit | Studio admin, designer | `app/(app)/projects/[projectId]/visit/[visitId]/page.tsx` |
| `/projects/[projectId]/finishes` | Finishes | Finishes used on this project | Studio admin, designer | `app/(app)/projects/[projectId]/finishes/page.tsx` |
| `/projects/[projectId]/documents` | Documents | Documents and uploads | Studio admin, designer | `app/(app)/projects/[projectId]/documents/page.tsx` |
| `/projects/[projectId]/documents/[documentId]` | Review Imported Document | Review what AI read from a document, then accept it | Studio admin, designer | `app/(app)/projects/[projectId]/documents/[documentId]/page.tsx` |

### Client Portal

Inside the `(app)` route group, for people whose role is `client`.

| Route | Screen Title | Purpose | Who Can Access | File |
|---|---|---|---|---|
| `/portal` | Home | Client home: their projects, presentations, things to sign and invoices | Client. Studio roles are redirected to `/dashboard` | `app/(app)/portal/page.tsx` |
| `/portal/paid` | Thank You | Thank you page after a card payment | Any signed in person | `app/(app)/portal/paid/page.tsx` |
| `/portal/signatures/[requestId]` | Sign a Document | Sign a document while signed in | A client who is a member of the request's project, or the studio team as a read only preview | `app/(app)/portal/signatures/[requestId]/page.tsx` |
| `/messages` | Messages | The client's conversation with the studio | Client. Studio roles are redirected to `/inbox?type=message` | `app/(app)/messages/page.tsx` |

## API Routes

Route handlers under `app/api/`. `proxy.ts` does not run on `/api` paths, so each handler does its own check.

### Sign In

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/auth/[...all]` | GET, POST | Better Auth handler: email codes, passkeys, sessions. The code request passes a bot check first | Anyone. Rate limited | `app/api/auth/[...all]/route.ts` |

### AI

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/ask` | POST | Ask AI from the command palette. Streams an answer using read only tools scoped to the studio | Studio admin, designer. 30 questions per person per hour | `app/api/ask/route.ts` |

### Uploads and Files

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/uploads` | POST | Issues a short lived token so the browser can upload straight to the private store | Studio admin, designer, for a project in their studio | `app/api/uploads/route.ts` |
| `/api/branding/logo` | POST | Replaces a studio logo | Studio admin | `app/api/branding/logo/route.ts` |
| `/api/branding/[studioId]/[which]` | GET | Serves a studio's uploaded logo, light or dark | Anyone. Logos are public by nature | `app/api/branding/[studioId]/[which]/route.ts` |
| `/api/finishes/image` | POST | Stores a picture for a finish | Studio admin, designer (`suppliers.manage`) | `app/api/finishes/image/route.ts` |
| `/api/finishes/[finishId]/image` | GET | Serves a finish picture | Studio admin, designer of the owning studio | `app/api/finishes/[finishId]/image/route.ts` |
| `/api/inspiration/[itemId]/image` | GET | Serves an inspiration image | Studio admin, designer of the owning studio | `app/api/inspiration/[itemId]/image/route.ts` |
| `/api/products/[productId]/image` | GET | Serves the stored copy of a product picture | Studio admin, designer of the owning studio | `app/api/products/[productId]/image/route.ts` |
| `/api/plans/[planId]/source` | GET | Serves an uploaded plan file | Studio admin, designer of the owning studio | `app/api/plans/[planId]/source/route.ts` |
| `/api/renders/[renderId]/image` | GET | Serves a render or its starting image | Studio admin, designer of the owning studio | `app/api/renders/[renderId]/image/route.ts` |
| `/api/site-visits/[itemId]/file` | GET | Serves a site visit photo or voice note | Studio admin, designer of the owning studio | `app/api/site-visits/[itemId]/file/route.ts` |

### PDFs and Exports

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/projects/[projectId]/proposals/[proposalId]/pdf` | GET | The proposal as a branded PDF | Studio admin, designer | `app/api/projects/[projectId]/proposals/[proposalId]/pdf/route.ts` |
| `/api/projects/[projectId]/schedule-pdf` | GET | The furniture and finishes schedule as a PDF, whole project or one room | Studio admin, designer | `app/api/projects/[projectId]/schedule-pdf/route.ts` |
| `/api/projects/[projectId]/moodboard-pdf` | GET | The moodboard as a branded PDF | Studio admin, designer | `app/api/projects/[projectId]/moodboard-pdf/route.ts` |
| `/api/orders/[requestId]/pdf` | GET | A purchase order PDF | Studio admin, designer (`projects.view_costs`) | `app/api/orders/[requestId]/pdf/route.ts` |
| `/api/finance/gst` | GET | GST summary for a period as a spreadsheet file | Studio admin, designer (`projects.view_costs`) | `app/api/finance/gst/route.ts` |

### Presentations

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/present/[presentationId]/image` | GET | Serves an image that is part of a presentation | A viewer allowed to see that presentation | `app/api/present/[presentationId]/image/route.ts` |
| `/api/present/[presentationId]/schedule-pdf` | GET | Client copy of the schedule, client prices only | A viewer allowed to see that presentation | `app/api/present/[presentationId]/schedule-pdf/route.ts` |
| `/api/present/live/[sessionId]` | GET | Polled about once a second while presenting live. Returns the presenter's screen and who is following | The presenter and viewers of that session | `app/api/present/live/[sessionId]/route.ts` |

### Xero

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/xero/connect` | GET | Starts the Xero connection and redirects to Xero | Studio admin | `app/api/xero/connect/route.ts` |
| `/api/xero/callback` | GET | Xero returns here. Checks the signed state, swaps the code for tokens, saves the connection | Studio admin, the same person who started | `app/api/xero/callback/route.ts` |
| `/api/xero/mock-pay` | POST | Marks a pretend Xero document paid. Answers 404 unless `XERO_MOCK=1` outside production | Test and local only | `app/api/xero/mock-pay/route.ts` |

### Payments

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/payments/mock-checkout` | GET | Stands in for the hosted checkout page. Answers 404 unless `STRIPE_MOCK=1` outside production | Test and local only | `app/api/payments/mock-checkout/route.ts` |

### Webhooks

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/webhooks/resend-inbound` | POST | Supplier replies from the mail provider, filed on the request they answer | Signed by the mail provider (`RESEND_WEBHOOK_SECRET`) | `app/api/webhooks/resend-inbound/route.ts` |
| `/api/webhooks/stripe` | POST | Checkout paid, paid later, or expired | Signed by Stripe (`STRIPE_WEBHOOK_SECRET`) | `app/api/webhooks/stripe/route.ts` |
| `/api/webhooks/xero` | POST | An invoice or bill changed in Xero | Signed by Xero (`XERO_WEBHOOK_KEY`) | `app/api/webhooks/xero/route.ts` |

### Cron

| Route | Methods | Purpose | Who Can Call | File |
|---|---|---|---|---|
| `/api/cron/pinterest-sync` | GET | Brings new pins in from linked boards | Vercel Cron (`CRON_SECRET` bearer token) | `app/api/cron/pinterest-sync/route.ts` |
| `/api/cron/scrape-due` | GET | Starts supplier imports that are due | Vercel Cron (`CRON_SECRET` bearer token) | `app/api/cron/scrape-due/route.ts` |
| `/api/cron/presentation-reminders` | GET | Presentation reminders and daily housekeeping | Vercel Cron (`CRON_SECRET` bearer token) | `app/api/cron/presentation-reminders/route.ts` |
| `/api/cron/signing-reminders` | GET | One reminder for each proposal still waiting to be signed | Vercel Cron (`CRON_SECRET` bearer token) | `app/api/cron/signing-reminders/route.ts` |
| `/api/cron/payment-reminders` | GET | Payment reminders due today, for studios that have them switched on | Vercel Cron (`CRON_SECRET` bearer token) | `app/api/cron/payment-reminders/route.ts` |
| `/api/cron/xero-sync` | GET | Checks open invoices and bills against Xero | Vercel Cron (`CRON_SECRET` bearer token) | `app/api/cron/xero-sync/route.ts` |

## Other Routes

| Route | Purpose | Source |
|---|---|---|
| `/manifest.webmanifest` | Web app manifest, so the app can be added to a home screen | `app/manifest.ts` |
| `/.well-known/workflow/*` | Endpoints added by Vercel Workflow for running background jobs. Excluded from `proxy.ts` | `withWorkflow` in `next.config.ts` |
| `/brand/*` | Static logos and images | `public/brand/` |

Error and fallback screens: `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`, and loading skeletons in `app/(app)/loading.tsx` and `app/(app)/projects/[projectId]/loading.tsx`.

## Related

- [Server Actions](server-actions.md)
- [Webhooks and Cron](webhooks-and-cron.md)
- [Authorisation](../architecture/authorisation.md)
