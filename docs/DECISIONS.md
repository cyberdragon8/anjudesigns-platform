# Key Decisions

The main design decisions behind Studio Anju, in the style of architecture decision records. Each gives the context, the decision, and what follows from it.

These are drawn from what the code and the existing documents show. They were written after the fact. Where the reason is stated in a code comment or an earlier document, it is given. Where it is inferred, it says so.

| # | Decision |
|---|---|
| 1 | One application, one database, one file store |
| 2 | Studios share a database and are separated by `studio_id` |
| 3 | No passwords |
| 4 | Accounts by invitation only |
| 5 | Permissions as one small matrix |
| 6 | Server actions for every write |
| 7 | One zod schema per form |
| 8 | Money as integer cents, and no AI in money maths |
| 9 | AI proposes, the designer decides |
| 10 | One model per task behind a gateway |
| 11 | Durable workflows for slow work |
| 12 | Single statement writes instead of transactions |
| 13 | Render per request, cache almost nothing |
| 14 | Private files served through checking routes |
| 15 | Suppliers by email, not by login |
| 16 | Supplier imports try the cheapest source first |
| 17 | Xero is the ledger |
| 18 | Hosted checkout for card payments |
| 19 | Help is part of the build |
| 20 | Mock modes for every outside service |
| 21 | Everything in Sydney, except AI |

## 1. One Application, One Database, One File Store

**Context.** A small studio needs a tool that one person can maintain.

**Decision.** A single Next.js application on Vercel, one Postgres database and one private file store. Background work runs inside the same deployment.

**Consequences.** Nothing else to deploy or keep in step. The cost is that every part shares one release and one set of limits.

## 2. Studios Share a Database and Are Separated by `studio_id`

**Context.** The platform is built for many studios, with one in use.

**Decision.** Every studio owned table carries a required `studio_id`. Every query filters on it. The studio comes from the session, never from the address.

**Consequences.** Simple to run and to query. Separation depends on every query being written correctly, so `tests/isolation.test.ts` fails when a new table lacks the column, and browser tests try to cross studios. A person works in one studio at a time. See [Multi-Tenancy](architecture/multi-tenancy.md).

## 3. No Passwords

**Context.** Clients sign in rarely and would forget a password. Passwords are also the usual way accounts are taken over.

**Decision.** Email one time codes, with passkeys as an optional faster way in.

**Consequences.** Nothing to reuse or leak. Sign in depends on email delivery, so without the email key nobody can sign in on production. Email codes can never be switched off, so there is always a way back in. See [Authentication](architecture/authentication.md).

## 4. Accounts by Invitation Only

**Context.** The people who should have access are known: the studio's team and its clients.

**Decision.** Sign up is off. Accounts are created by the seed script, a team invitation or a client invitation to a project. A passkey can only be added by someone already signed in.

**Consequences.** A code request for an unknown address creates nothing, and the screen says the same thing either way.

## 5. Permissions as One Small Matrix

**Context.** Three roles with clear differences.

**Decision.** Nine named actions and one table in `lib/auth/permissions.ts`, read through `can(actor, action)`.

**Consequences.** Easy to read and to test. Rules that depend on a record, such as "a client sees only their own projects", are checked beside the query that loads the record. See [Authorisation](architecture/authorisation.md).

## 6. Server Actions for Every Write

**Context.** Forms need validation, permission checks and plain error messages.

**Decision.** Every mutation is a server action that returns `{ ok: true }` or `{ ok: false }` with field or form errors. Route handlers are kept for files, PDFs, uploads, webhooks, cron and sign in.

**Consequences.** No separate write API to design or document. Each action must do its own checks, because any signed in browser can call any action. See [Server Actions](reference/server-actions.md).

## 7. One Zod Schema per Form

**Decision.** Each form has one schema in `lib/validation/`. The browser uses it for instant feedback and the server action parses with the same schema.

**Consequences.** The two can never disagree. Messages are written once.

## 8. Money as Integer Cents, and No AI in Money Maths

**Context.** Prices, GST, discounts and margins must be exactly right and explainable.

**Decision.** All money is whole cents in integers and all percentages are basis points. The rules are pure functions in `lib/pricing/` and `lib/selection/figures.ts` with unit tests. No model calculates a price.

**Consequences.** No rounding drift. The best margin optimiser is an exact method, not a guess. See [Pricing Engine](architecture/pricing-engine.md).

## 9. AI Proposes, the Designer Decides

**Context.** AI output can be wrong, and the studio is accountable for what a client or supplier receives.

**Decision.** Every AI result is a draft or a suggestion with an accept step. Schemes are built only from real catalogue products, chosen from a numbered list the code provides.

**Consequences.** A wrong result costs a moment of review, not a mistake sent to a client. It also means every AI feature needs a review screen.

## 10. One Model per Task Behind a Gateway

**Decision.** Calls go through the Vercel AI Gateway using the AI SDK. `lib/ai/models.ts` names the model for each role.

**Consequences.** A model is changed in one place. Different providers are used for text, images, embeddings and speech without separate keys in the code. See [AI](architecture/ai.md).

## 11. Durable Workflows for Slow Work

**Context.** Reading a document, making a render or importing a supplier takes longer than a page request should, and a function can end midway.

**Decision.** Slow work runs as Vercel Workflow jobs made of retried steps. If a job cannot be queued, the same work runs after the response instead. Each record carries a status the screen polls.

**Consequences.** Jobs survive restarts and a failed step is retried. Local development needs Node 22.13 or later. See [Background Work](architecture/background-work.md).

## 12. Single Statement Writes Instead of Transactions

**Context.** The database is reached over Neon's HTTP driver, which has no interactive transactions.

**Decision.** Anything that must not race is written as one SQL statement: spending a one time link, claiming a signing request, claiming a payment, counting a rate limit, moving a project stage forward.

**Consequences.** Correct under concurrency without transactions. Each such write needs care to express as one statement.

## 13. Render per Request, Cache Almost Nothing

**Context.** Nearly every screen depends on who is signed in and shows data that changes often.

**Decision.** Signed in pages export `instant = false` and render on the server per request. The only cached function is the year in the footer. After a change, the client calls `router.refresh()`.

**Consequences.** No stale data and no invalidation to get wrong. Every page view reads the database. This is inferred from the code. No document states it as a decision. See [Rendering and Caching](architecture/rendering-and-caching.md).

## 14. Private Files Served Through Checking Routes

**Decision.** The file store is private. The browser uploads with a short lived token limited to one project's path, and every read goes through a route that checks the studio first.

**Consequences.** A file address cannot be shared or guessed. Every image costs a function call. Studio logos are the one public exception. See [File Storage](architecture/storage.md).

## 15. Suppliers by Email, Not by Login

**Context.** Suppliers will not sign in to a studio's tool.

**Decision.** Availability checks and purchase orders go by email. Each carries a reply address with a token, so the reply is filed on the request by a signed webhook. A reply can also be pasted in by hand.

**Consequences.** Nothing for a supplier to learn. It depends on an inbound email domain being set up.

## 16. Supplier Imports Try the Cheapest Source First

**Decision.** An import tries a product feed, then a sitemap with structured product data, then link preview tags, then AI page reading. Trade portals are signed in to through their login form, without a headless browser. A paid proxy is off unless switched on for a supplier.

**Consequences.** Most sites cost nothing to read. The importer honours robots rules and spaces its requests. See [Scraping Pipeline](architecture/scraping-pipeline.md).

## 17. Xero Is the Ledger

**Context.** The studio already keeps its books in Xero.

**Decision.** The platform creates invoices and bills and sends them to Xero. Payments are read back from Xero. The Finance page is a guide, not a ledger.

**Consequences.** One source of truth for the books. Every send carries an idempotency key so a retry cannot create a duplicate. See [Xero Sync](architecture/xero-sync.md).

## 18. Hosted Checkout for Card Payments

**Decision.** Clients pay on the payment provider's own hosted page. The app learns the outcome from a signed webhook.

**Consequences.** Card details never reach the app, which keeps it out of card data handling. The amount is always worked out on the server. See [Card Payments](architecture/card-payments.md).

## 19. Help Is Part of the Build

**Decision.** Every screen maps to a help article and every tooltip links to one. A unit test fails otherwise.

**Consequences.** Help cannot fall behind the product. Adding a page means writing or extending an article. See [Help Centre](features/help-centre.md).

## 20. Mock Modes for Every Outside Service

**Decision.** AI, Xero and card payments each have a switch that swaps in a pretend version. Email and SMS can be captured to a file. All of these are ignored when `NODE_ENV` is `production`.

**Consequences.** The whole product can be run and tested without outside accounts. The mocks cannot prove the real services behave the same way, so each needs a check against the real thing. See [Testing](operations/testing.md).

## 21. Everything in Sydney, Except AI

**Context.** The studio and its clients are in Australia.

**Decision.** The database is in Sydney and functions run in `syd1` beside it. AI processing happens with model providers overseas.

**Consequences.** Low latency between the app and its data. Client content leaves Australia when AI is used, which the privacy policy must say. See [Security](SECURITY.md).

## Adding a Decision

When a change makes or reverses a decision of this size, add an entry here in the same pull request: context, decision, consequences.

## Related

- [Architecture](ARCHITECTURE.md)
- [Contributing](CONTRIBUTING.md)
