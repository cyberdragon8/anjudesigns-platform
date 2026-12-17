# Outside Services

Each service Studio Anju depends on: what it is used for, where the code is, how it is set up, and whether it has been proven against the real thing. Settings are listed in [ENVIRONMENT.md](ENVIRONMENT.md).

| Service | Used for | Proven against the real service |
|---|---|---|
| Neon Postgres | All data | Yes |
| Vercel Blob | Files | Yes |
| Vercel AI Gateway | All AI | Yes |
| Vercel Workflow and Cron | Background and scheduled jobs | Locally yes. Not yet on Vercel |
| Resend | Email out and supplier replies in | No |
| MessageMedia | Text messages | No |
| Xero | Invoices, bills, payments | No |
| Oxylabs | Proxy for supplier imports | No |
| Vercel BotID | Bot check on sign in | No (only runs on Vercel) |
| Pinterest | Reading public boards | Yes |

## Neon Postgres

- **Code:** `lib/db/index.ts`. Drizzle over Neon's HTTP driver, created on first use.
- **Where:** project `anjustudio-db`, Sydney, free plan.
- **Know this:** the HTTP driver has no interactive transactions. Anything that must not race is written as one statement (see the one time link claim in `app/present/actions.ts` and the rate limit counter). The `vector` extension is used for style matching.
- **Before launch:** move to a paid plan for backups and size. See [LAUNCH.md](LAUNCH.md).

## Vercel Blob

- **Code:** `lib/storage/`, `app/api/uploads/route.ts`.
- **Where:** private store `anjustudio-files`, Sydney.
- **How uploads work:** the browser asks `/api/uploads` for a token, sending which project and what kind of file. The route checks the person and the project, then issues a token limited to that path, those file types and a size limit. The browser uploads straight to the store.

## Vercel AI Gateway

- **Code:** `lib/ai/`. Models are named once, in `lib/ai/models.ts`.
- **Changing a model:** change the name there. If it is the embedding model, the vector size must stay 1,536 or every stored vector must be remade.
- **Cost:** renders are the main spend. Set a budget and alert on the AI Gateway page in Vercel.
- **Data location:** content sent to AI is processed by model providers overseas. This must be stated in the privacy policy.

## Vercel Workflow and Cron

- **Code:** `workflows/`, `lib/jobs/start.ts`, `app/api/cron/`, schedules in `vercel.ts`.
- **Cron guard:** every scheduled route checks `Authorization: Bearer ${CRON_SECRET}`.
- **Workflow endpoints** under `/.well-known/workflow/` are excluded from `proxy.ts`.
- **To check on Vercel:** that the four jobs appear under Cron Jobs and run, and that a supplier import started from the app runs to the end.

## Resend

- **Code:** `lib/email/index.ts` (sending), `app/api/webhooks/resend-inbound/route.ts` (replies), `lib/orders/webhook.ts` (signature check).
- **Sending:** needs `RESEND_API_KEY` and a verified sending domain.
- **Supplier replies:** each request is sent with a reply address `orders+<token>@<INBOUND_EMAIL_DOMAIN>`. Resend receives the reply and posts it to the webhook, which checks the signature, finds the request by the token and files the message on it.
- **To set up replies:** add an inbound domain in Resend, point its webhook for received email at `https://app.<domain>/api/webhooks/resend-inbound`, and copy the signing secret into `RESEND_WEBHOOK_SECRET`.
- **Unproven:** the field names read from the inbound payload (`to`, `cc`, `from`, `subject`, `text`, `email_id`) follow Resend's documentation and have not been checked against a real delivery.

## MessageMedia

- **Code:** `lib/sms/index.ts`.
- **Used for:** telling a client a presentation is ready, and reminders.
- **Numbers:** Australian mobiles are converted to international form. Anything else is skipped.
- **Unproven:** never sent a real message.

## Xero

- **Code:** `lib/xero/`, `app/api/xero/`, `app/api/webhooks/xero/route.ts`, `app/(app)/settings/accounting/`, `app/(app)/projects/[projectId]/money/`.
- **Setup:** the steps are in [LAUNCH.md](LAUNCH.md) under Setting Up the Xero App.
- **Connect flow:** `/api/xero/connect` sets a signed, ten minute cookie and sends the admin to Xero. `/api/xero/callback` checks the cookie against the returned state and the signed in person, swaps the code for tokens, picks the organisation just approved, and saves it.
- **Files to read first:** `payloads.ts` (what is sent, pure and tested), `sync.ts` (when it is sent), `client.ts` (tokens and errors).
- **Pretend Xero:** `mock.ts`, on when `XERO_MOCK=1` outside production. `/api/xero/mock-pay` marks one of its documents paid and exists only in that mode.
- **Unproven:** all of it against a real organisation. The call most likely to differ is adding a project as a tracking option. If it fails, documents are still sent without tracking and the reason appears under Recent Activity.

## Oxylabs

- **Code:** `lib/scraping/supplier-fetch.ts`.
- **Used for:** supplier imports only, and only for suppliers with the proxy switched on in their import settings. It is not used for Pinterest, link previews or anything else.
- **Unproven:** never run with real credentials.

## Vercel BotID

- **Code:** `instrumentation-client.ts`, `app/api/auth/[...all]/route.ts`.
- **What it does:** checks the request that sends a sign in code. It only logs until `BOTID_ENFORCE=1`. If the check itself fails, the sign in goes ahead.

## Pinterest

- **Code:** `lib/inspiration/pinterest.ts`, `lib/inspiration/pinterest-sync.ts`.
- **How:** reads the public feed of a board. No Pinterest account or API key is involved. Secret boards cannot be read. Pinterest decides how many pins a feed returns.

## Supplier Websites

- **Code:** `lib/scraping/`.
- **Manners:** identifies itself as `StudioAnjuBot`, obeys `robots.txt`, and spaces its requests.
- **What worked for the first twelve suppliers** is recorded in [STATUS.md](STATUS.md).
