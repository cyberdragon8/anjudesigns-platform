# Settings

Every environment variable the app reads. Set them in Vercel for Production and Preview, and pull them locally with `vercel env pull .env.local`. Never commit `.env.local`.

"Without it" says what happens when the variable is missing, so you can tell what is safe to leave until later.

## Required

| Variable | What it is | Without it |
|---|---|---|
| `DATABASE_URL` | Neon Postgres connection (pooled). Added by the Neon integration | The app cannot start |
| `DATABASE_URL_UNPOOLED` | Direct connection, used by migrations | Migrations fall back to `DATABASE_URL` |
| `BETTER_AUTH_SECRET` | Signs sessions and the Xero connect state | Sign in does not work |
| `BLOB_READ_WRITE_TOKEN` | Private file store. Added by the Blob integration | Uploads and stored pictures fail |
| `CREDENTIALS_KEY` | 32 random bytes, base64. Encrypts supplier logins and Xero tokens | Saving a supplier login or connecting Xero fails. **If this key is lost, supplier logins must be re-entered and Xero reconnected** |
| `CRON_SECRET` | Vercel sends it with scheduled jobs | Scheduled jobs answer 401 and do nothing |
| `NEXT_PUBLIC_ROOT_DOMAIN` | The domain, such as `studioanju.com.au`. `app.` and `www.` are derived from it | Defaults to `studioanju.com.au` |

AI calls authenticate to the Vercel AI Gateway automatically on Vercel. Locally, `vercel env pull` provides the token.

## Sign In Address

| Variable | What it is | Without it |
|---|---|---|
| `BETTER_AUTH_URL` | The address people use, such as `https://app.studioanju.com.au` | Worked out from Vercel's own variables, which is right for previews. **Set it for production before anyone adds a passkey** |
| `PASSKEY_RP_ID` | The site name passkeys are tied to | The host in `BETTER_AUTH_URL` |
| `BOTID_ENFORCE` | `1` to block sign in code requests judged automated | They are logged, not blocked |

## Email and Text Messages

| Variable | What it is | Without it |
|---|---|---|
| `RESEND_API_KEY` | Sends all email | Locally, emails print to the terminal. **In production, sending throws, so nobody can sign in** |
| `EMAIL_FROM` | The From line | `Studio Anju <no-reply@studioanju.com.au>` |
| `SUPPORT_EMAIL` | Where support requests are sent | Requests are saved but nobody is emailed |
| `INBOUND_EMAIL_DOMAIN` | Domain for supplier reply addresses (`orders+token@...`) | Replies go to the designer's own inbox and are not filed on the order |
| `RESEND_WEBHOOK_SECRET` | Checks inbound reply webhooks | Inbound replies are refused |
| `MESSAGEMEDIA_API_KEY`, `MESSAGEMEDIA_API_SECRET` | Text messages | Text messages are skipped. Email still goes |
| `MESSAGEMEDIA_SENDER` | Sender name or number | MessageMedia's default |

## Website Enquiries

The studio's website posts its enquiry form to `/api/public/enquiry`, and each enquiry becomes a lead. See [reference/enquiry-intake.md](reference/enquiry-intake.md) for the request format.

| Variable | What it is | Without it |
|---|---|---|
| `ENQUIRY_SECRET` | The secret shared with the website, used to sign each enquiry. At least 16 characters; use 32 random bytes, such as `openssl rand -hex 32`. Set the same value on the website | The address answers 404 and no enquiries are taken. This is the default |
| `ENQUIRY_STUDIO_SLUG` | The slug of the studio that receives enquiries, such as `studio-anju` | The only studio is used when exactly one exists (test studios aside). With more than one, the address answers 404 |

## Card Payments

| Variable | What it is | Without it |
|---|---|---|
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_` or `sk_live_`). Turns on Pay by Card in the client portal | Card payments are off and the button is hidden |
| `STRIPE_WEBHOOK_SECRET` | Signing secret of the webhook to `/api/webhooks/stripe`, sending `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired` | Payments are taken but never confirmed here. The settings screen warns |
| `STRIPE_MOCK` | `1` outside production uses a pretend checkout, for local work and browser tests | |

## Xero

| Variable | What it is | Without it |
|---|---|---|
| `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET` | The Xero app | The Accounting screen says Xero is not set up |
| `XERO_WEBHOOK_KEY` | Checks Xero's webhooks | Payments show after the daily check or the button, not within minutes |
| `XERO_SCOPES` | Replaces the list of permissions asked for | The default list in `lib/xero/config.ts` |

## Supplier Imports

| Variable | What it is | Without it |
|---|---|---|
| `OXYLABS_USERNAME`, `OXYLABS_PASSWORD` | Proxy for supplier sites that block direct requests | Imports go direct, even for suppliers with the proxy switched on |
| `OXYLABS_ENDPOINT` | Proxy address | `pr.oxylabs.io:7777` |

## Seeding

| Variable | What it is |
|---|---|
| `SEED_ADMIN_EMAILS` | Comma separated emails made studio admins by `pnpm db:seed` |

## Test and Local Only

None of these have any effect in production.

| Variable | What it does |
|---|---|
| `AI_MOCK=1` | AI jobs return fixed results |
| `XERO_MOCK=1` | A pretend Xero answers instead of the real one |
| `RATE_LIMITS=off` | Turns off the app's own request limits |
| `EMAIL_CAPTURE_FILE`, `SMS_CAPTURE_FILE` | Emails and texts are written to a file instead of sent, for tests to read |
| `MOBILE_SHOTS` | A folder. The device audit saves a picture of every screen there |

## Set by Vercel

`VERCEL`, `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL` and `NODE_ENV` are read but never set by hand.

## Not Used

`NEXT_PUBLIC_APP_URL` is read only by the holding page for its Sign In link. Leave it unset unless the public site is served from a different address to the app.
