# Launch Runbook

What has to be true before real clients use AnjuStudio, and how to look after it once they do. Work through it top to bottom.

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
| `BOTID_ENFORCE` | Set to `1` to block automated sign in code requests | Suspected bots are logged, not blocked |

The sending domain must be verified in Resend before the key will work.

## 3. People

Seed the first studio admins, who then invite everyone else from Settings, Team:

```
SEED_ADMIN_EMAILS=first@example.com,second@example.com pnpm db:seed
```

## 4. Domains

Attach `app.` and `www.` of the chosen domain to the Vercel project and set `NEXT_PUBLIC_ROOT_DOMAIN` to it. The other two domains redirect to it. The marketing site on `www.` is not built yet. It shows a holding page with a sign in link.

## 5. Check on a Preview Before Going Live

These parts could not be proven without the real services:

- A sign in code arrives by email, and a sixth request inside fifteen minutes is refused
- A client notice arrives by email and by text
- A supplier reply lands on its order
- The daily and hourly jobs appear under Cron Jobs in Vercel and run
- A supplier import started from the app runs to the end (it runs as a background workflow)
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

- Xero (client invoices, supplier bills, payment status). Needs a Xero developer app and a demo company to build against
- The marketing site on `www.`
- Privacy policy and terms of use pages. These need the business's legal details and a legal review. The privacy policy must say that data is stored in Sydney and that AI features send content to model providers overseas
