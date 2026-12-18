# Card Payments Architecture

How card payments are taken, confirmed and recorded. The provider is Stripe, used through its hosted Checkout page. The user facing flow is in the [Card Payments feature guide](../features/card-payments.md).

## Design Goals

| Goal | How It Is Met |
|---|---|
| Card details never reach the app | The client enters them on the provider's hosted page |
| The browser cannot choose the amount | The amount owing is worked out on the server from the invoice |
| Nobody else can mark an invoice paid | Completion happens only in a webhook whose signature verifies |
| A repeated notice changes nothing | One row per checkout session, claimed in a single statement |
| The books match | Each payment is recorded in Xero once, with an idempotency key |
| It can be tested without the provider | A mock mode runs the same completion code |

## Components

```mermaid
flowchart LR
  C[Client browser] -->|startCardPayment| A[Server action]
  A --> S[lib payments stripe]
  S -->|create session| P[Payment provider]
  C -->|pays on hosted page| P
  P -->|signed webhook| W[Webhook route]
  W --> K[lib payments complete]
  K --> DB[(Postgres)]
  W -->|after response| X[lib xero sync]
  X --> XR[Xero]
  W -->|after response| N[Email to studio]
```

| File | Role |
|---|---|
| `lib/payments/amounts.ts` | Pure rules: what can be paid, minimum amount, key mode, labels |
| `lib/payments/complete.ts` | Pure rules for completion, written against a small `PaymentStore` interface so they are tested without a database |
| `lib/payments/stripe.ts` | The provider client, checkout creation, signature check, fee lookup, and the real `paymentStore` |
| `lib/payments/notify.ts` | Email to whoever raised the invoice |
| `app/(app)/portal/pay-actions.ts` | The server action a client calls |
| `app/api/webhooks/stripe/route.ts` | The webhook |
| `app/api/payments/mock-checkout/route.ts` | The pretend checkout page |

## Switching It On

| Condition | Effect |
|---|---|
| `STRIPE_SECRET_KEY` not set and no mock | Card payments are off. The button is hidden and the action refuses |
| A test key | Card payments on, no real money taken. The settings screen says test mode is on |
| A live key | Real payments |
| `STRIPE_WEBHOOK_SECRET` not set | The webhook route answers 404. Payments would be taken but never confirmed, so the settings screen warns |

## Amounts

- Amounts are integer cents in AUD, the provider's smallest currency unit.
- The minimum is 50 cents. `providerAmount` throws for anything smaller or not a safe integer.
- An invoice can be paid by card only when its status is `in_xero` or `part_paid`, its Xero status is `AUTHORISED`, and at least the minimum is owing.
- The checkout is always for the full amount still owing. Part payments by card are not offered.
- After a payment, the invoice's amount paid is capped at its total.

## Checkout Creation

`startCheckout` first closes any earlier pending checkout for the same invoice by asking the provider to expire it, so one invoice cannot be paid twice from two open pages. It then creates a Checkout session in payment mode with one line item, the client's email, and metadata naming the studio and invoice. The same metadata is put on the payment intent. A `card_payments` row is inserted as `pending` with the session id.

## Idempotency

`card_payments.stripe_session_id` is unique. The claim in `paymentStore.claim` is one insert with an on-conflict update that only applies when the existing row is not already paid and belongs to the same invoice. It returns the row id the first time and nothing on a repeat, so `completeCheckout` reports `duplicate` and stops.

The invoice update is also a single statement that adds the amount in the database, capped at the total, and sets `paid` or `part_paid`. A Xero read landing at the same moment cannot be overwritten with a stale figure.

## Webhook Events

| Event | Handling |
|---|---|
| `checkout.session.completed` | Completed, if the session is in payment mode, its payment status is paid, the currency is AUD, the amount is a positive integer, and the metadata holds valid studio and invoice ids |
| `checkout.session.async_payment_succeeded` | Same as above |
| `checkout.session.expired` | The pending row is marked `expired` |
| Anything else | Acknowledged and ignored |

The signature is verified with the provider's library against `STRIPE_WEBHOOK_SECRET` before the body is trusted. A bad signature answers 400. The invoice named in the metadata must belong to the studio named there, or the event is ignored.

## Payment States

```mermaid
stateDiagram-v2
  [*] --> pending: Checkout opened
  pending --> paid: Signed webhook claims the session
  pending --> expired: Session expired or replaced
  paid --> [*]
  expired --> [*]
```

A pending row older than a day is shown as Not Completed, because a checkout page stays open for a day at most.

## Recording in Xero

Once paid, each row carries a second state, `xero_status`.

```mermaid
stateDiagram-v2
  [*] --> queued: Payment received
  queued --> recorded: Xero accepts the payment
  queued --> failed: Xero definitely refuses
  queued --> queued: Not connected, no account chosen, or Xero unreachable
  failed --> recorded: Retried and accepted
  recorded --> [*]
```

`recordCardPayment` in `lib/xero/sync.ts`:

- skips a row that is not paid or already has a Xero payment id
- needs a connected Xero, a chosen card payments account, and an invoice that is in Xero
- sends one payment with the idempotency key `card-payment-<id>`, dated the day it was paid, referencing the payment intent
- on success stores the Xero payment id and reads the invoice back

`pushQueuedCardPayments` retries queued and failed rows, up to 50, before every check against Xero and when the card account is saved. It stops at the first one that stays queued, since the cause is likely to affect the rest.

Until a payment is recorded, `withCardPayments` adds its amount to what Xero reports as paid, so an invoice never appears unpaid in the gap. When Xero later reports the payment back, the Finance page leaves out that copy by matching the Xero payment id.

## The Fee

After responding to the webhook, `recordFee` reads the provider's fee from the settled charge and stores it in `fee_cents`. It is best effort and for the bookkeeper's reference when reconciling payouts against the clearing account. It is not sent to Xero.

## After the Response

The webhook returns as soon as the payment is claimed and the invoice updated. Reading the fee, recording in Xero and emailing the studio run afterwards through Next.js `after()`. If any of those fail, the payment is still marked paid, and the Xero step is retried by the next sync.

## Mock Mode

`STRIPE_MOCK=1` outside production replaces the provider. `startCheckout` inserts the pending row with a `cs_mock_` session id and returns the address of `/api/payments/mock-checkout`. That route answers 404 unless mock mode is on. It runs the same `completeCheckout` and `paymentStore` code a real webhook does, records in Xero (itself usually mocked), and redirects to the Thank You page. The browser test `e2e/card-payments.spec.ts` also sends a signed pretend webhook.

## Limits and Gaps

- Refunds and disputes are not handled.
- Surcharging the provider's fee to the client is not built.
- Payment attempts are limited to 10 per person per 10 minutes.
- The provider client retries network failures twice and times out after 20 seconds.
- Whether card payments have been run with a live key is not confirmed in code.

## Related

- [Card Payments Feature Guide](../features/card-payments.md)
- [Xero Sync](xero-sync.md)
- [Invoices and Bills](../features/invoices-and-bills.md)
- [Finance](../features/finance.md)
- [Environment Variables](../ENVIRONMENT.md)
- [Data Model](../DATA-MODEL.md)
