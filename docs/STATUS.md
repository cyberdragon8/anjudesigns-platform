# Status

What is built, what is being built, what is not built, and what has not yet been proven against real services.

This page goes out of date fastest. Update it when a pull request merges or something here is proven. Last reviewed against the code on 19 December 2026, at migration `0023`.

## In One Paragraph

The platform covers the whole path from brief to delivered furniture: projects and rooms, AI room schemes, a supplier catalogue with website imports, selections with trade cost and client price, floor plans and 3D, AI renders, presentations with client approvals, e-signature, supplier ordering by email, Xero invoicing and bills, card payments, finance, a client portal and a help centre. The earlier stack of pull requests has been merged into `main`, as the Git history shows. Several outside services were recorded as not yet proven against the real thing, and this page cannot confirm from code whether that has changed.

## Built

Each area has a guide. The list is in [Features](FEATURES.md).

| Area | Guide |
|---|---|
| Projects, rooms, budget, stages | [Projects and Rooms](features/projects-and-rooms.md) |
| Clients | [Clients](features/clients.md) |
| Reading a document into a brief | [Documents and Brief Import](features/documents-and-brief-import.md) |
| Proposals | [Proposals](features/proposals.md) |
| Site visits | [Site Visits](features/site-visits.md) |
| Inspiration, style profiles, moodboards | [Inspiration and Moodboard](features/inspiration-and-moodboard.md) |
| Suppliers and website imports | [Suppliers](features/suppliers.md) |
| Catalogue and price lists | [Catalogue](features/catalogue.md) |
| Finishes and samples | [Finishes and Samples](features/finishes-and-samples.md) |
| AI room schemes | [Room Schemes](features/room-schemes.md) |
| Selections, budget and margin | [Selections and Budget](features/selections-and-budget.md) |
| Floor plans and 3D | [Floor Plans and 3D](features/floor-plans-and-3d.md) |
| AI renders | [Renders](features/renders.md) |
| Presentations and approvals | [Presentations and Approvals](features/presentations-and-approvals.md) |
| Live presenting | [Live Presenting](features/live-presenting.md) |
| E-signature | [E-Signature](features/e-signature.md) |
| Ordering | [Ordering](features/ordering.md) |
| Invoices and bills through Xero | [Invoices and Bills](features/invoices-and-bills.md) |
| Card payments | [Card Payments](features/card-payments.md) |
| Finance | [Finance](features/finance.md) |
| Client portal | [Client Portal](features/client-portal.md) |
| Messages | [Messages](features/messages.md) |
| Dashboard and inbox | [Dashboard and Inbox](features/dashboard-and-inbox.md) |
| Ask AI and search | [Ask AI and Search](features/ask-ai-and-search.md) |
| Team, branding, security | [Team, Branding and Security](features/team-branding-and-security.md) |
| Help centre and support | [Help Centre](features/help-centre.md) |
| Privacy policy and terms of use pages | `app/privacy/page.tsx`, `app/terms/page.tsx`. Whether they have had a legal review is not confirmed in code |

## In Development

These features are being built on other branches. **They are not in this branch and are not documented as existing anywhere in these documents.** When each merges, add a guide under `docs/features/` using the template in [Contributing](CONTRIBUTING.md), then move it to the Built table above.

| Feature | Guide To Add When It Merges |
|---|---|
| Leads | `docs/features/leads.md` |
| A proposal engine with e-sign | Extend `docs/features/proposals.md` and `docs/features/e-signature.md`, or add `docs/features/proposal-engine.md` |
| A Reports section | `docs/features/reports.md` |
| A new dashboard | Update `docs/features/dashboard-and-inbox.md` |
| A project email system with project codes | `docs/features/project-email.md`, and update `docs/architecture/email-and-sms.md` |
| Time tracking | `docs/features/time-tracking.md` |
| Variations | `docs/features/variations.md` |
| A delivery calendar with receiving and supplier deposits | `docs/features/delivery-calendar.md`, and update `docs/features/ordering.md` |
| Sourcing tools: Find Similar, fit check, room templates, price alerts, sample library | `docs/features/sourcing-tools.md`, or one page each |
| AI meeting notes | `docs/features/meeting-notes.md`, and update `docs/architecture/ai.md` |
| Weekly summaries | `docs/features/weekly-summaries.md` |
| A budget rebalancer | `docs/features/budget-rebalancer.md`, and update `docs/architecture/pricing-engine.md` |

For each one, a later pass should also update [Routes](reference/routes.md), [Server Actions](reference/server-actions.md), [Data Model](DATA-MODEL.md), [Environment Variables](ENVIRONMENT.md), [Background Work](architecture/background-work.md), [AI](architecture/ai.md) where it applies, and the feature list in the root README.

## Last Test Results

On this branch on 19 December 2026:

| Check | Result |
|---|---|
| Unit tests (`pnpm test`) | 36 files, 521 tests, all pass |
| Browser tests | Not run for this documentation change. There are 30 spec files |
| Typecheck, lint, build | Not run for this documentation change, which touches no code |

## Built but Not Proven Against the Real Thing

This table is carried over from the earlier version of this page, written on 14 December 2026. Each item worked in tests against a stand in and needed a check against the real service. Whether each has since been checked is not confirmed in code. Card payments have been added to the list because they are tested against a pretend checkout.

| Area | What Had Not Been Proven |
|---|---|
| Xero | Everything. Built against Xero's published API and a pretend Xero |
| Card payments | The real payment provider. Tested against a pretend checkout and signed test webhooks |
| Resend | Sending real email, and the shape of inbound reply deliveries |
| MessageMedia | Sending a real text message |
| Oxylabs | Importing through the proxy |
| Vercel in production | Scheduled jobs, background jobs, the bot check, Better Auth's own request limits |
| Trade portals | Signing in to a real supplier's portal. Tested against a public practice login page only |
| Passkeys | Real devices. Tested with the browser's built in pretend authenticator |
| Plan reading | Real architectural drawings. Tested on a drawn sample |
| Phones and tablets | Real devices. Tested in browser emulation |

The checks to run are in [Launch Runbook](LAUNCH.md).

## Not Built

| Item | Note |
|---|---|
| Public marketing site on `www.` | A holding page with a sign in link is in place |
| Attaching the supplier's own invoice file to a Xero bill | Not in the Xero build |
| Keeping Xero contact details in step after the first match | Contacts are matched or created once, by name |
| Curved walls on plans | Not supported by the plan format |
| Tracing over a plan uploaded as a PDF | Works for image uploads only |
| A headless browser for trade portals | Portals are signed in to through their login form |
| A studio switcher | A person works in one studio |
| A screen for reading saved support requests | Requests are saved and emailed. No screen lists them |
| Alerting, uptime checks and error tracking | Not defined in the repository |

## Known Oddities Found While Documenting

Found by reading the code for this documentation. None has been fixed here, because this change touches documentation only.

| Oddity | Where | Effect |
|---|---|---|
| Purchase order numbers have no uniqueness constraint | `supplier_requests.po_number`, numbered by reading existing numbers | Two orders drafted at the same moment could share a number |
| A stalled supplier import is only closed by a manual import | The hourly cron route skips a supplier with a queued or running import and does not close old ones | A stalled run blocks scheduled imports for that supplier until someone starts one by hand |
| The logo tooltip suggests a vector file | `lib/help/tips.ts`, against `/api/branding/logo` which refuses vector files | The tip contradicts the upload |
| The Help Centre home has no help link of its own | `/help` passes a route that is not in `routeHelp` | No link is drawn there |
| An expired signing request can still be cancelled or resent | Expiry is worked out when read, not stored | Minor. The two actions check only the stored status |
| A person can belong to only one studio in practice | `getContext` takes the first membership, and team invitations refuse an address from another studio | The schema allows more than the application supports |

## Paused Work Recorded Earlier

The earlier version of this page recorded a full code review for bugs, in five passes, that was started and paused before any pass reported. Whether it has been finished is not confirmed in code.

## Supplier Catalogue

The earlier version of this page recorded a first import of twelve trade suppliers, giving about 13,570 products and 63,763 variants as counted on 15 December 2026. Two suppliers published no prices and several published few sizes, so those needed a price list or manual entry. These figures are from the database at that time and have not been checked again. Supplier names are left out of this document.

## Related

- [Features](FEATURES.md)
- [Launch Runbook](LAUNCH.md)
- [Security](SECURITY.md)
- [Original Build Plan](PLAN.md)
