# Status

Where the build stands as of 14 December 2026. This page goes out of date fastest. Update it when a pull request merges or something here is proven.

## In One Paragraph

Every phase of [the plan](PLAN.md) is built except the public marketing site, which is on hold, and the privacy and terms pages, which need legal input. Nothing is merged or live. The work is a stack of eighteen pull requests plus this documentation. Several outside services have not yet been proven against the real thing, and a code review for bugs was started and paused.

## Pull Requests

Each is based on the one before. Merge in number order. All database migrations (0000 to 0014) are already applied to the shared database.

| # | Branch | What it adds |
|---|---|---|
| 1 | `phase-0-foundation` | Sign in, roles, the app shell, help centre, branding, forms |
| 2 | `phase-1-projects` | Clients, projects, rooms, budget, reading proposals, writing proposals |
| 3 | `phase-2-inspiration` | Links, uploads, Pinterest boards, image analysis, style profiles, moodboard |
| 4 | `phase-3-catalogue` | Suppliers, discount rules, catalogue, price lists, website imports |
| 5 | `phase-4-selection` | Items per room, product options, budget and margin, best margin within budget |
| 6 | `phase-5-plans` | Plan upload and redraw, plan editor, 3D view |
| 7 | `phase-6-renders` | AI room renders |
| 8 | `phase-7-presentations` | Client presentations, one time links, comments, approvals, notices |
| 9 | `phase-8-ordering` | Stock checks, purchase orders, tracking, supplier replies |
| 10 | `gaps-1-team-pricing` | Team management, logo upload, client price options |
| 11 | `gaps-2-jobs-images-portals` | Background jobs, stored product pictures, trade portal sign in |
| 12 | `gaps-3-plans-renders` | L shaped rooms and angled walls, tracing, furniture placement, walking in 3D, version restore, changing one item in a render |
| 13 | `gaps-4-import-speed` | Faster first imports |
| 14 | `gaps-5-import-coverage` | Imports work on more kinds of supplier site |
| 15 | `phase-10-hardening` | Request limits, bot check, security headers, error pages, launch runbook |
| 16 | `phase-9-xero` | Xero: invoices, bills, payments |
| 17 | `mobile-sweep` | Phone and tablet menu, touch sizes, device audit |
| 18 | `passkeys` | Passkey sign in |
| 19 | `documentation` | This documentation |

## Last Test Results

On the `passkeys` branch: types clean, lint clean, 158 unit tests pass, production build succeeds, 49 browser tests pass across desktop, iPad and iPhone.

## Built but Not Proven Against the Real Thing

These work in tests against stand ins. Each needs a check before it is relied on. The checks are listed in [LAUNCH.md](LAUNCH.md).

| Area | What has not been proven |
|---|---|
| Xero | Everything. Built against Xero's published API and a pretend Xero |
| Resend | Sending real email, and the shape of inbound reply deliveries |
| MessageMedia | Sending a real text message |
| Oxylabs | Importing through the proxy |
| Vercel in production | Scheduled jobs, background jobs, the bot check, Better Auth's own request limits |
| Trade portals | Signing in to a real supplier's portal. Tested against a public practice login page only |
| Passkeys | Real devices. Tested with the browser's built in pretend authenticator |
| Plan reading | Real architectural drawings. Tested on a drawn sample |
| Phones and tablets | Real devices. Tested in browser emulation |

## Not Built

| Item | Why |
|---|---|
| Public marketing site on `www.` | On hold. A holding page with a sign in link is in place |
| Privacy policy and terms of use pages | Need the business's legal details and a legal review |
| Attaching the supplier's own invoice file to a Xero bill | Left out of the first Xero build |
| Keeping Xero contact details in step after the first match | Contacts are matched or created once, by name |
| Curved walls on plans | Not supported by the plan format |
| Tracing over a plan uploaded as a PDF | Works for image uploads only |
| A headless browser for trade portals | Portals are signed in to through their login form. Add only if a real portal needs it |

## Paused

**A full code review for bugs.** Five independent passes (access and security, money and Xero, imports and jobs, plans and renders, forms and screens) were started and stopped before any reported. Nothing has been found or fixed by it. It should be finished before real client use.

## The First Real Job

The studio's first real project and its twelve trade suppliers are loaded into the shared database under the Anju Designs studio. No client details are kept in this repository. Nobody can sign in to see it until the studio's admins are seeded (`pnpm db:seed`).

### Supplier Imports

A full import was run for each supplier on 14 December 2026 using the importer's own functions. What worked for each site:

| Supplier | How it is read | Products | Notes |
|---|---|---|---|
| Castlery | Country sitemap named in `robots.txt`, product blocks | 1,302 | |
| Coco Republic | Product sitemap, product blocks | 1,392 | |
| RJ Living | Sitemap (the product feed is closed to crawlers), product blocks | 4,071 | 46,279 options. **Only 415 pictures were copied to storage. Picture copying stopped early and needs rerunning** |
| Satara Living | Top level pages from a compressed sitemap, product blocks | About 1,560 | A few early duplicates may remain |
| Zenn Design | Product feed | 721 | |
| Cosh Living | Product feed | 607 | |
| Casa Blanco | Sitemap, product blocks | 323 | |
| MCM House | Product feed | 247 | 4,166 options |
| Rachel Donath | Product feed | 142 | |
| Grazia and Co | Product sitemap, link preview tags | 111 | **No prices on the site. Needs a price list or manual prices** |
| Nomi | Sitemap, link preview tags | 87 | **No prices on the site. Needs a price list or manual prices** |
| GlobeWest | Product sitemap, product blocks | About 3,025 expected | **Still importing when this was written** |

All imports are set to run on request only. Turn on a schedule per supplier on its screen once the results have been looked over.

## Needed to Go Live

1. Review and merge the pull requests in order.
2. Resend key and a verified sending domain, plus an inbound domain for supplier replies.
3. Seed the studio's admins.
4. Attach the domains and set `BETTER_AUTH_URL`.
5. MessageMedia keys.
6. A Xero developer app, tested against a demo company.
7. Move the database to a paid plan and give previews their own branch.
8. Finish the bug review.
9. Privacy policy and terms.

The full checklist with the reasons is [LAUNCH.md](LAUNCH.md).
