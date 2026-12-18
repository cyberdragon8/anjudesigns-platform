# Launch Runbook

What has to be true before real clients rely on an environment, and how to look after it once they do. Work through it top to bottom when setting up a new environment, and use it as a checklist for an existing one.

Several items here are settings in Vercel, Neon and other services. The repository cannot show whether they have been done. Tick them off against the real environment.

## 1. Environment Variables

Every variable is described in [Environment Variables](ENVIRONMENT.md). These are the ones a working production needs, grouped by what stops working without them.

| Variable | What It Is For | Without It |
|---|---|---|
| `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BLOB_READ_WRITE_TOKEN`, `CREDENTIALS_KEY` | The core | The app does not work |
| `RESEND_API_KEY` | Sign in codes, client notices and supplier emails | Nobody can sign in on production |
| `CRON_SECRET` | Scheduled jobs | They answer 401 and do nothing |
| `BETTER_AUTH_URL` | The address people use | Passkeys may be tied to the wrong address |
| `SUPPORT_EMAIL` | Where support requests are sent | Requests are saved but nobody is emailed |
| `INBOUND_EMAIL_DOMAIN`, `RESEND_WEBHOOK_SECRET` | Supplier replies landing on the request | Replies go to the designer's own inbox only |
| `MESSAGEMEDIA_API_KEY`, `MESSAGEMEDIA_API_SECRET` | Text messages to clients | Email only |
| `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET` | Connecting a studio to Xero | The Accounting screen says Xero is not set up |
| `XERO_WEBHOOK_KEY` | Payments showing within minutes | Payments show after the daily check or a refresh |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Card payments | Card payments are off, or payments are taken but not confirmed |
| `OXYLABS_USERNAME`, `OXYLABS_PASSWORD` | Proxy for supplier sites that block imports | Imports go direct |
| `BOTID_ENFORCE` | Set to `1` to block automated sign in code requests | Suspected bots are logged, not blocked |

The sending domain must be verified in Resend before the key will work.

Keep `CREDENTIALS_KEY` safe and unchanged. Losing it means supplier logins must be entered again and Xero reconnected.

## 2. Database

1. Apply migrations: `pnpm db:migrate`. See [Migrations](operations/migrations.md).
2. Use a database plan with enough backup history to restore to a moment in time. At least seven days is the earlier recommendation.
3. Give previews and tests their own database branch, so test data never mixes with real data. In the Neon integration settings in Vercel, turn on a branch per preview deployment.

## 3. People

Seed the first studio admins, who then invite everyone else from Settings, Team:

```bash
SEED_ADMIN_EMAILS="first@example.com,second@example.com" pnpm db:seed
```

The first address is also made a platform `super_admin` when the seed creates the account.

## 4. Domains

1. Attach the `app.` host, the `www.` host and the root domain to the Vercel project. `NEXT_PUBLIC_ROOT_DOMAIN` defaults to `studioanju.com.au`.
2. Attach any other domains the studio owns as redirects to the `www.` host.
3. Set `BETTER_AUTH_URL` to the `app.` address before people start adding passkeys.

Passkeys belong to the web address they were made on. Passkeys made on a preview address or a temporary address will not work on the final one. People can still sign in with an email code and add a new passkey.

The marketing site on `www.` is not built. It shows a holding page with a sign in link.

## 5. Outside Services

### Email

1. Verify the sending domain in Resend.
2. For supplier replies, add an inbound domain, point its webhook for received email at `https://app.<root domain>/api/webhooks/resend-inbound`, and copy the signing secret into `RESEND_WEBHOOK_SECRET`. Set `INBOUND_EMAIL_DOMAIN`.

### Setting Up the Xero App

Do this against a Xero demo company first.

1. At developer.xero.com create a web app. Set the redirect address to `https://app.<root domain>/api/xero/callback`.
2. Copy the client id and secret into Vercel.
3. In the app's Webhooks tab, subscribe to Invoices, set the delivery address to `https://app.<root domain>/api/webhooks/xero`, and copy the webhook key into `XERO_WEBHOOK_KEY`. Xero then tests the address. It should show as OK.
4. The app asks Xero for the permissions listed as `DEFAULT_SCOPES` in `lib/xero/config.ts`. If Xero refuses the connection over permissions, set `XERO_SCOPES` to the names the app is offered.

### Card Payments

1. Set `STRIPE_SECRET_KEY`. Start with a test mode key.
2. Add a webhook to `https://app.<root domain>/api/webhooks/stripe` sending `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
3. On the Accounting screen, choose the Xero account card payments are recorded against.

### AI

Set a monthly budget and an alert on the AI Gateway page in Vercel. Renders are the main cost.

## 6. Checks Against the Real Services

These parts are tested against stand ins, so each needs a check on the real environment. Do them on a preview where possible.

| Check | Pass When |
|---|---|
| Sign in code | A code arrives by email. A sixth request for one address inside fifteen minutes is refused |
| Passkey | One can be added on a real phone, tablet and computer, signs in, and the notice email arrives |
| Client notice | A presentation notice arrives by email and by text |
| Supplier reply | A reply to a request lands on that request |
| Scheduled jobs | The four jobs appear under Cron Jobs in Vercel and run |
| Background job | A supplier import started from the app runs to the end |
| Xero | Against a demo company: connect, choose accounts, send a deposit invoice and confirm it appears in Xero with the right account, tax and tracking. Mark it paid in Xero and confirm it shows as paid in the app. Record, send, approve and batch pay a bill. Send the same invoice twice quickly and confirm Xero holds one |
| Xero tracking | A project is added as a tracking option. If that call fails, documents are still sent without tracking and the reason is listed under Recent Activity |
| Card payment | With a test mode key: pay an invoice, confirm it shows as paid in the app and the payment is recorded in Xero. Let a checkout expire and confirm it is marked expired |
| Bot check | With `BOTID_ENFORCE` unset, sign in a few times, then search the logs for "flagged as automated". If real sign ins are not flagged, set it to `1` |
| Trade portal | A supplier's trade portal can be signed in to and trade prices are read |
| Plan reading | A real architectural drawing is redrawn well enough to edit |
| Devices | The main screens work on a real phone and tablet |

## 7. Protection That Is Already On

- Sign in codes: hashed, ten minute life, five attempts, five codes per address per fifteen minutes, and limits per network address
- One time links: twenty tries per network address per ten minutes
- Security headers on every response, including a content security policy
- Every table carries its studio, checked by `tests/isolation.test.ts`
- Supplier logins, portal sessions and Xero tokens are encrypted with `CREDENTIALS_KEY`

The full list is in [Security](SECURITY.md).

## 8. Backups

- **Database:** restore to a moment in time from the Neon console, within the history the plan keeps.
- **Files:** not versioned. Deleting a record's file removes it for good. A database restore does not bring files back.

## 9. Watching It

See [Monitoring](operations/monitoring.md).

- **Errors:** every failed request is logged with a reference. The person who hit it sees the same reference on the error page. Search runtime logs for `request_error` or for the reference.
- **AI spend:** the AI Gateway page in Vercel.
- **Imports:** each supplier page shows its import history.
- **Xero:** Recent Activity on the Accounting screen.
- **Speed and visits:** Speed Insights and Analytics in Vercel.

## 10. Legal

The privacy policy at `/privacy` and the terms at `/terms` are pages in the app. Confirm they carry the business's legal details and have had a legal review. The privacy policy must say that data is stored in Sydney and that AI features send content to model providers overseas.

## 11. Not Built

See [Status](STATUS.md).

## Related

- [Deployment and Release](operations/deployment.md)
- [Environment Variables](ENVIRONMENT.md)
- [Integrations](INTEGRATIONS.md)
- [Security](SECURITY.md)
