# Webhooks and Cron

Every endpoint that is called by an outside service or a scheduler, not by a person.

## Webhooks

A webhook is a request an outside service sends to the app when something happens on its side. Each one is checked by a signature over the raw request body before anything else is done.

| Endpoint | Sent By | Verified With | Handles |
|---|---|---|---|
| `POST /api/webhooks/resend-inbound` | Resend, when a supplier replies by email | `RESEND_WEBHOOK_SECRET`, a signature over the id, timestamp and body, with a timestamp window | `email.received`. Other event types are acknowledged and ignored |
| `POST /api/webhooks/stripe` | Stripe, when a checkout finishes or closes | `STRIPE_WEBHOOK_SECRET`, through Stripe's own signature check | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired` |
| `POST /api/webhooks/xero` | Xero, when an invoice or bill changes | `XERO_WEBHOOK_KEY`, an HMAC of the exact body, compared in constant time | Invoice events. Xero's own validation calls are answered the same way |

### What Each Answers

| Endpoint | Situation | Answer |
|---|---|---|
| `resend-inbound` | Signature wrong or missing | 401 |
| `resend-inbound` | Body cannot be read | 400 |
| `resend-inbound` | Not a received email | 200 with `ignored` |
| `stripe` | Card payments not set up, or no signing secret | 404 |
| `stripe` | Signature wrong or too old | 400 |
| `stripe` | Event handled or not relevant | 200 with `received` |
| `xero` | Signature wrong | 401 with an empty body |
| `xero` | Signature right | 200 with an empty body, straight away. The work is done after the response |

### Idempotency

A webhook can be delivered more than once. Each handler is safe to repeat.

| Endpoint | How a Repeat Is Recognised |
|---|---|
| `resend-inbound` | `email_messages.provider_id` is unique. A second delivery of the same message is stored once |
| `stripe` | `card_payments.stripe_session_id` is unique and the payment is claimed by one statement. A repeat finds it already recorded |
| `xero` | The handler re-reads the document from Xero and writes its current state. `payments` has a unique index on studio and Xero payment id |

### Work Done After the Response

Two handlers answer first and finish the work with `after` from `next/server`:

- Stripe: reading the provider's fee, recording the payment in Xero and emailing the studio.
- Xero: fetching the changed documents and updating invoices, bills and payments.

### Setting Them Up

| Service | Point It At | Then |
|---|---|---|
| Resend | `https://app.<root domain>/api/webhooks/resend-inbound`, for received email on the inbound domain | Copy the signing secret into `RESEND_WEBHOOK_SECRET`, and set `INBOUND_EMAIL_DOMAIN` |
| Stripe | `https://app.<root domain>/api/webhooks/stripe`, sending the three checkout events above | Copy the signing secret into `STRIPE_WEBHOOK_SECRET` |
| Xero | `https://app.<root domain>/api/webhooks/xero`, subscribed to Invoices | Copy the webhook key into `XERO_WEBHOOK_KEY`. Xero then tests the address |

Detail for each is in [Ordering](../features/ordering.md), [Card Payments](../architecture/card-payments.md) and [Xero Sync](../architecture/xero-sync.md).

## OAuth Callback

Not a webhook, but also called as the result of an outside service.

| Endpoint | Purpose | Check |
|---|---|---|
| `GET /api/xero/connect` | Sends a studio admin to Xero to approve the connection | `studio.manage_accounting` |
| `GET /api/xero/callback` | Xero sends the admin back here | A signed state cookie with a ten minute life, and it must be the same person in the same studio who started |

## Cron Schedule

Scheduled jobs are Vercel Cron entries in `vercel.ts`. Vercel calls each path with a `GET` request. Schedules are in UTC. Brisbane is UTC plus 10 hours all year.

| Path | Cron Expression | UTC | Brisbane | Purpose |
|---|---|---|---|---|
| `/api/cron/scrape-due` | `15 * * * *` | Every hour at 15 minutes past | Every hour at 15 minutes past | Start supplier imports that are due |
| `/api/cron/pinterest-sync` | `0 17 * * *` | 5 pm daily | 3 am daily | Bring new pins in from linked boards |
| `/api/cron/xero-sync` | `0 19 * * *` | 7 pm daily | 5 am daily | Check invoices and bills still open in Xero |
| `/api/cron/presentation-reminders` | `0 23 * * *` | 11 pm daily | 9 am daily | One reminder per presentation waiting three days. Also clears old rate limit counters and sign in records older than twelve months |
| `/api/cron/signing-reminders` | `30 23 * * *` | 11:30 pm daily | 9:30 am daily | One reminder per proposal still waiting to be signed, the number of days before its link runs out that the studio chose in Proposal Settings. An optional email (`signing_reminder`), so it is not sent to someone who has unsubscribed |
| `/api/cron/payment-reminders` | `5 23 * * *` | 11:05 pm daily | 9:05 am daily | For every studio with payment reminders switched on, the reminders due today. Optional emails (`payment_reminder`, `payment_reminder_final`), one person at a time, so a client who has unsubscribed is not sent one and the step is recorded as Not Sent, Unsubscribed |

### Limits per Run

| Path | Limit |
|---|---|
| `scrape-due` | Up to 20 due suppliers. A supplier with an import already queued or running is skipped |
| `pinterest-sync` | Up to 40 boards, least recently synced first. Up to 25 new images analysed per touched project. Time limit 300 seconds |
| `xero-sync` | Every studio with a connected Xero |
| `presentation-reminders` | Up to 50 presentations |
| `signing-reminders` | Up to 200 requests waiting to be signed |

### Guard

Every cron route checks that the `Authorization` header equals `Bearer` followed by `CRON_SECRET`. If the variable is not set, or the header does not match, the route answers 401.

### What Each Returns

Each answers with a small JSON summary, useful when reading logs.

| Path | Fields |
|---|---|
| `scrape-due` | `due`, `started` |
| `pinterest-sync` | `boards`, `added` |
| `xero-sync` | `studios`, `checked` |
| `presentation-reminders` | `presentations`, `sent` |
| `signing-reminders` | `sent`, `skipped` (held back because the person unsubscribed or their address bounced) |
| `payment-reminders` | `studios`, `sent`, `failed`, `skipped` (held back because the client unsubscribed or their address is flagged), `day` |

### Running One by Hand

Cron jobs run only on the production deployment. To run one locally, start the app and send a `GET` request to the path with the `Authorization` header set from your local `CRON_SECRET`.

## Related

- [Background Work](../architecture/background-work.md)
- [Routes](routes.md)
- [Environment Variables](../ENVIRONMENT.md)
- [Security](../SECURITY.md)
