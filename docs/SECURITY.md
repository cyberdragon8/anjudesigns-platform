# Security

What protects Studio Anju and its data, where each protection lives in the code, and what is still to do. Read with [ARCHITECTURE.md](ARCHITECTURE.md).

## What Is Being Protected

- **Client information:** names, addresses, briefs, plans of their homes, photos, budgets.
- **Commercial information:** trade prices, supplier discounts and margin. Clients must never see these.
- **Access:** supplier trade logins, the Xero connection, people's accounts.

## Who Can See What

| Protection | How | Where |
|---|---|---|
| One studio cannot see another's data | Every table has `studio_id` and every query filters on it. Ids from the browser are matched with the studio, so a guessed id finds nothing | `lib/auth/session.ts`, all `queries.ts` files. `tests/isolation.test.ts` guards new tables. Browser tests try another studio's project, plan, render, order and supplier and expect "not found" |
| Roles | One permission table, checked on the server in every page and action | `lib/auth/permissions.ts`, `tests/permissions.test.ts` |
| Clients never see cost, supplier or margin | What a client sees is built from client prices only, on the server | `lib/presentations/content.ts`. `e2e/presentations.spec.ts` searches the client's pages for cost and supplier text |
| A client sees only their own projects | Membership of the project is required | `lib/presentations/access.ts`, `app/(app)/portal/page.tsx` |

## Signing In

| Protection | Detail |
|---|---|
| No passwords | Email one time codes and optional passkeys. Nothing to reuse or leak |
| Invitation only | Sign up is off. A code request for an unknown address creates nothing, and the screen says the same thing either way |
| Codes | Six digits, stored hashed, ten minute life, five attempts |
| Passkeys | Can only be added while signed in. The person is emailed when one is added. Email codes cannot be turned off, so there is always a way back in |
| Sessions | Fourteen days, in Postgres, in an http only cookie |
| Bot check | Vercel BotID on the code request. Logs only until `BOTID_ENFORCE=1` |

## Request Limits

Counted in the database so they hold across server instances. The app's own limits are in `lib/security/rate-limit.ts`. Limits on sign in routes are Better Auth's, set in `lib/auth/index.ts`.

| What | Limit |
|---|---|
| Sign in codes to one email address | 5 per 15 minutes |
| Code requests from one network address | 6 per 5 minutes |
| Code attempts from one network address | 12 per 5 minutes |
| Passkey sign in attempts from one network address | 20 per 5 minutes |
| Any other sign in route, per network address | 30 per minute |
| One time link tries from one network address | 20 per 10 minutes |
| Support requests per person | 5 per hour |
| Sends to Xero per person | 40 per minute |

Better Auth's limits are on only in production. The app's own are always on unless `RATE_LIMITS=off` outside production.

## One Time Presentation Links

- The token is 32 random bytes. Only its hash is stored.
- A link is spent by one database statement that succeeds only while it is unused, so two people opening it at once cannot both get in.
- It is spent when the visitor presses Open, not when the page loads, so an email scanner does not use it up.
- The session it becomes is limited to that one presentation and ends when the link would have expired (1 to 30 days, chosen by the designer).
- A designer can revoke a link at any time.

## Secrets at Rest

Supplier trade logins, the session cookies from signing in to a trade portal, and Xero tokens are encrypted with AES-256-GCM before they are stored (`lib/crypto/secret-box.ts`). The key is `CREDENTIALS_KEY`, held only in Vercel. They are decrypted only at the moment of use and never sent to the browser or written to logs.

## Addresses People Supply

A link to inspiration, a Pinterest board, a product picture or a supplier site is an address the server is asked to fetch. `lib/net/safe-fetch.ts` is the only way to do that. It:

- allows only http and https
- resolves the name and refuses private, loopback, link local and cloud metadata addresses, including IPv6 and IPv4 written as IPv6
- follows redirects itself and checks every hop the same way
- caps the size of what it will read and how long it will wait

A trade portal session is only ever sent to the portal's own site.

## Files

- The file store is private. Nothing has a public address.
- Uploads get a short lived token limited to one project's path, an allowed list of file types and a size limit (15 MB for images, 25 MB for documents and plans).
- Images are checked by their content, not their name or declared type.
- Every file is served by a route that first checks the studio.

## Webhooks and Scheduled Jobs

| Endpoint | Check |
|---|---|
| `/api/webhooks/resend-inbound` | Signature over id, timestamp and body, with a timestamp window. A repeat delivery is stored once |
| `/api/webhooks/xero` | HMAC of the exact body with the app's webhook key, compared in constant time |
| `/api/public/enquiry` | HMAC of timestamp and exact body with `ENQUIRY_SECRET`, compared in constant time, with a five minute window. Answers 404 until the secret is set. A repeat enquiry is stored once |
| `/api/cron/*` | `CRON_SECRET` bearer token |
| `/api/xero/callback` | Signed state cookie, ten minute life, and it must be the same person in the same studio who started |

## Browser Protections

Sent with every response (`next.config.ts`):

- a content security policy that allows the app's own files, pictures, the file store and Vercel analytics, and refuses framing, plugins and other form targets
- HSTS for two years including subdomains
- no content type sniffing, no framing, a strict referrer policy, and camera, microphone, location, payment and USB switched off

`e2e/hardening.spec.ts` checks the headers and fails if the policy blocks anything the main screens load.

## Records

- `audit_log` records who did what for actions that matter (team changes, sends, approvals, Xero).
- Every failed request is logged with a reference, and the person sees the same reference (`instrumentation.ts`, `app/error.tsx`).
- `xero_sync_log` and each supplier's import history record what went to and came from outside.

## Known Gaps

| Gap | Risk | What to do |
|---|---|---|
| A full code review for bugs was started and paused before it reported | Unknown defects | Finish it before real client use |
| One database for production, previews and local work | A mistake in a preview or on a laptop changes real data | Give previews their own Neon branch. See [LAUNCH.md](LAUNCH.md) |
| Free database plan | Short backup history | Move to a paid plan with at least seven days of history |
| The content policy allows inline scripts | Weaker protection against injected script | Needed by Next.js as configured. Could be tightened with nonces |
| No privacy policy or terms pages | Legal, not technical | Needs the business's details and a legal review |
| AI providers are overseas | Client content leaves Australia when AI is used | Say so in the privacy policy |
| Files are not versioned | A deleted project's files are gone | Accept, or add a retention period before deletion |
| Bot check, Better Auth's limits and scheduled jobs only run on Vercel | Not yet seen working | Check on a preview. See [LAUNCH.md](LAUNCH.md) |
| No independent security test | Unknown | Arrange one before handling many clients' data |

## Reporting a Problem

Send security concerns to the address in `SUPPORT_EMAIL`. Until that is set, contact the studio directly.
