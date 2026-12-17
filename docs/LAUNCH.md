# Launch Runbook

What has to be true before real clients use Studio Anju, and how to look after it once they do. Work through it top to bottom.

## 1. Merge the Work

The build is a stack of pull requests, each based on the one before. Merge them in number order, starting at 1. Every database migration in them is already applied to the shared database, so merging does not change data.

## 2. Settings Still to Add in Vercel

| Setting | What it is for | Without it |
|---|---|---|
| `RESEND_API_KEY` | Sending sign in codes, client notices and supplier emails | Nobody can sign in on production |
| `SUPPORT_EMAIL` | Where support requests are sent | Requests are saved but nobody is emailed |
| `INBOUND_EMAIL_DOMAIN`, `RESEND_WEBHOOK_SECRET` | Supplier replies landing on the order | Replies go to the designer's own inbox only |
| `MESSAGEMEDIA_API_KEY`, `MESSAGEMEDIA_API_SECRET` | Text messages to clients | Email only |
| `OXYLABS_USERNAME`, `OXYLABS_PASSWORD` | Proxy for supplier sites that block imports | Imports go direct |
| `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET` | Connecting a studio to Xero | The Accounting screen says Xero is not set up |
| `XERO_WEBHOOK_KEY` | Payments showing here within minutes | Payments show after the daily check, or when someone chooses Check Xero for Payments |
| `BOTID_ENFORCE` | Set to `1` to block automated sign in code requests | Suspected bots are logged, not blocked |

The sending domain must be verified in Resend before the key will work.

### Setting Up the Xero App

Xero was built against Xero's published API and tested against a pretend Xero, not a real one. Do this against a Xero demo company first.

1. At developer.xero.com create a web app. Set the redirect address to `https://app.<your domain>/api/xero/callback`.
2. Copy the client id and secret into Vercel as above.
3. In the app's Webhooks tab, subscribe to Invoices, set the delivery address to `https://app.<your domain>/api/webhooks/xero`, and copy the webhook key into `XERO_WEBHOOK_KEY`. Xero then tests the address. It should show as OK.
4. The app asks Xero for: `openid profile email offline_access accounting.transactions accounting.contacts accounting.settings`. Xero has been moving new apps to narrower permission names. If Xero refuses the connection over permissions, set `XERO_SCOPES` to the names your app is offered.

## 3. People

Seed the first studio admins, who then invite everyone else from Settings, Team:

```
SEED_ADMIN_EMAILS=first@example.com,second@example.com pnpm db:seed
```

## 4. Domains

Attach `app.studioanju.com.au`, `www.studioanju.com.au` and `studioanju.com.au` to the Vercel project. `NEXT_PUBLIC_ROOT_DOMAIN` defaults to `studioanju.com.au`. Attach `studioanju.com` and `studioanju.au` (with their `www.`) as redirects to `www.studioanju.com.au`. The marketing site on `www.` is not built yet. It shows a holding page with a sign in link.

Passkeys belong to the web address they were made on. Set `BETTER_AUTH_URL` to `https://app.studioanju.com.au` before people start adding them. Passkeys made on a preview address or on the temporary `vercel.app` address will not work on the final one. People can still sign in with an email code and add a new passkey.

## 5. Check on a Preview Before Going Live

These parts could not be proven without the real services:

- A sign in code arrives by email, and a sixth request inside fifteen minutes is refused
- A passkey can be added on a real iPhone, iPad and Mac, signs in, and the notice email arrives
- A client notice arrives by email and by text
- A supplier reply lands on its order
- The daily and hourly jobs appear under Cron Jobs in Vercel and run
- A supplier import started from the app runs to the end (it runs as a background workflow)
- Xero, against a demo company: connect, choose accounts, send a deposit invoice and confirm it appears in Xero with the right account, tax and tracking. Mark it paid in Xero and confirm it shows as paid here. Record, send, approve and batch pay a bill. Send the same invoice twice quickly and confirm Xero holds one
- Xero project tracking: adding a project as a tracking option is the call most likely to differ from the documentation. If it fails, documents are still sent, without tracking, and the reason is listed under Recent Activity
- With `BOTID_ENFORCE` unset, sign in a few times, then search the logs for "flagged as automated". If real sign ins are not being flagged, set it to `1`

## 6. Protection That Is Already On

- Sign in codes: hashed, ten minute life, five attempts, five codes per address per fifteen minutes, and limits per network address
- One time links: twenty tries per network address per ten minutes
- Support requests: five per person per hour
- Security headers on every response, including a content policy
- Every table carries its studio, checked by `tests/isolation.test.ts`
- Supplier logins and stored sessions are encrypted with `CREDENTIALS_KEY`. Losing that key means re-entering supplier logins

## 7. Backups

The database is on Neon's free plan, which keeps a short history only and has a 0.5 GB size limit. Before real client work:

1. Move the Neon project to a paid plan and set history retention to at least seven days. This allows restoring to any moment in that window from the Neon console (Restore, choose a time).
2. Give previews their own database branch so test data never mixes with real data. In the Neon integration settings in Vercel, turn on a branch per preview deployment.

Files (plans, photos, renders, product pictures) are in Vercel Blob. They are not versioned. Deleting a project deletes its files.

## 8. Watching It

- **Errors:** every failed request is logged with a reference. The person who hit it sees the same reference on the error page. Search Vercel's runtime logs for `request_error` or for the reference.
- **AI spend:** set a monthly budget and alert on the AI Gateway page in Vercel. Renders are the main cost.
- **Imports:** each supplier page shows its import history, with what was read and what failed.
- **Speed and visits:** Speed Insights and Analytics in Vercel.

## 9. Not Built Yet

- Xero extras: attaching the supplier's own invoice file to a bill, and keeping contact details in step after the first match. Contacts are matched or created once, by name
- The marketing site on `www.`
- Privacy policy and terms of use pages. These need the business's legal details and a legal review. The privacy policy must say that data is stored in Sydney and that AI features send content to model providers overseas
