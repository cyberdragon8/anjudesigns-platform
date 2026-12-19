# Card Payments

A client can pay an issued invoice by card from their home page. The card form is the payment provider's own hosted page (Stripe Checkout), so card details never reach Studio Anju. The provider tells the app when the payment succeeds, the invoice is marked paid, and the payment is recorded in Xero.

## What It Does

- A Pay by Card button appears on a client's invoice when card payments are switched on and the invoice can be paid.
- The amount is always what is still owing, worked out on the server.
- After paying, the client lands on a Thank You page.
- The provider's webhook (a signed notice sent to the app) confirms the payment. The invoice becomes paid or part paid straight away.
- The payment is then recorded in Xero against the studio's chosen account for card takings. If that cannot be done yet, it waits and is tried again.
- The person who raised the invoice is emailed.

Card payments are off until `STRIPE_SECRET_KEY` is set. The design is covered in [Card Payments Architecture](../architecture/card-payments.md).

## User Flow

```mermaid
flowchart TD
  A[Client opens their home page] --> B{Invoice can be paid by card}
  B -->|No| C[Pay online link from Xero if there is one]
  B -->|Yes| D[Press Pay by Card]
  D --> E[Hosted checkout page]
  E -->|Pays| F[Thank You page]
  E -->|Leaves| G[Back to home page]
  F --> H[Webhook confirms payment]
  H --> I[Invoice marked paid]
  I --> J[Payment recorded in Xero]
  I --> K[Studio emailed]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/portal` | Client home with invoices and the Pay by Card button | Client |
| `/portal/paid` | Thank You page after checkout | Signed in user. Shows details only for a member of the invoice's project |
| `/settings/accounting` | Card Payments panel: whether cards are on, test mode, webhook warning, the Xero account for card payments | Studio admin |
| `/projects/[projectId]/money` | Card payments shown against invoices | Studio with cost access |
| `/api/webhooks/stripe` | The provider's webhook | Signed webhook only |
| `/api/payments/mock-checkout` | Pretend checkout for local work and tests | Only when `STRIPE_MOCK` is on outside production |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/portal/pay-actions.ts` | `startCardPayment` server action |
| `lib/payments/stripe.ts` | Provider client, `startCheckout`, signature check, fee lookup, the database side of completion |
| `lib/payments/complete.ts` | Pure completion rules: `checkoutFromEvent`, `completeCheckout`. Unit tested in `tests/card-payments.test.ts` |
| `lib/payments/amounts.ts` | Pure: what can be paid, minimum amount, labels |
| `lib/payments/notify.ts` | Email to the studio |
| `app/api/webhooks/stripe/route.ts` | Webhook handler |
| `lib/xero/sync.ts` | `recordCardPayment`, `pushQueuedCardPayments` |
| `app/(app)/settings/accounting/actions.ts` | `saveCardAccount` |

## Data Touched

| Table | How It Is Used |
|---|---|
| `card_payments` | One row per checkout session: amount, `status` of `pending`, `paid` or `expired`, fee, and the Xero recording state |
| `invoices` | `amount_paid_cents` and `status` are updated when a payment lands |
| `project_members` | Confirms the payer is a client on the invoice's project |
| `xero_connections` | `card_account_id`, the Xero account card payments are recorded against |
| `payments` | The Xero payment appears here once Xero reports it back |
| `xero_sync_log` | Whether recording in Xero worked |
| `rate_limits` | Payment attempts per person |

## Permissions

| Action | Rule |
|---|---|
| Start a payment | Any signed in user, but the invoice is only found if the user has a `project_members` row for its project in the same studio. In practice that is a client on the project |
| Webhook | No session. The provider's signature must verify against `STRIPE_WEBHOOK_SECRET` |
| Choose the Xero account for card payments | `studio.manage_accounting` |

## How It Works

### What Can Be Paid

`canPayByCard` requires all of:

- the invoice status is `in_xero` or `part_paid`
- its Xero status is `AUTHORISED`, meaning approved in Xero
- at least 50 cents is still owing, the provider's minimum in Australian dollars

Drafts, invoices waiting as drafts in Xero, voided and fully paid invoices cannot be paid by card.

### Card Payment and Webhook

```mermaid
sequenceDiagram
  participant C as Client
  participant App as Studio Anju
  participant DB as Postgres
  participant P as Payment Provider
  participant X as Xero

  C->>App: startCardPayment with invoice id
  App->>DB: Rate limit and project membership check
  App->>P: Close any earlier open checkout for this invoice
  App->>P: Create checkout session for the amount owing
  App->>DB: Insert card_payments row as pending
  App-->>C: Checkout page address
  C->>P: Enters card details and pays
  P-->>C: Redirect to the Thank You page
  P->>App: Webhook checkout session completed
  App->>App: Verify signature
  App->>DB: Claim the session as paid in one statement
  App->>DB: Add amount to the invoice and set status
  App-->>P: Received
  App->>P: Read the fee after responding
  App->>X: Record payment with idempotency key
  X-->>App: Payment id
  App->>DB: Mark recorded in Xero
  App->>C: Thank You page now shows received
```

- The checkout session carries the studio id and invoice id as metadata. The webhook trusts only those and the amount the provider reports.
- The claim is one insert-or-update on the unique session id that succeeds only if the row is not already paid. A repeated notice is recognised as a duplicate and changes nothing.
- The invoice update is worked out in the database, capped at the invoice total, so a Xero update landing at the same moment is not overwritten.
- The webhook answers quickly. Reading the fee, recording in Xero and emailing the studio happen after the response.

### Recording in Xero

`recordCardPayment` records one payment against the invoice in Xero, using the account chosen for card payments. The `xero_status` on the row is `queued`, `recorded` or `failed`. It stays queued when Xero is not connected, no account has been chosen, or Xero cannot be reached. A definite refusal, such as paying more than is owing, is marked failed and needs a person. Queued and failed payments are retried before every check against Xero, and when the card account is saved.

While a card payment waits to be recorded, its amount is added to what Xero says has been paid, so reading the invoice back from Xero never makes it look unpaid.

### The Thank You Page

`/portal/paid` does not assume the payment has landed. It shows "received" only when the `card_payments` row for that session is `paid`. Otherwise it says the payment is being confirmed.

## Edge Cases and Limits

- Payment attempts are limited to 10 per person per 10 minutes.
- Starting a new payment closes any earlier unfinished checkout for the same invoice, so it cannot be paid twice. If the provider refuses to close one because it was paid a moment ago, that payment arrives by webhook as usual.
- A `checkout.session.expired` notice marks the row expired. A pending row older than a day is shown as Not Completed.
- Only payments in Australian dollars with a payment status of paid are accepted from the webhook.
- Without `STRIPE_WEBHOOK_SECRET` the webhook route answers 404. Payments would be taken but never confirmed here, and the settings screen warns about it.
- A test key takes no real money. The settings screen says when test mode is on.
- The provider's fee is read on a best effort basis and stored for the bookkeeper's reference. It is not sent to Xero by this code.
- Refunds are not handled in this code.

## Related

- [Card Payments Architecture](../architecture/card-payments.md)
- [Invoices and Bills](invoices-and-bills.md)
- [Client Portal](client-portal.md)
- [Xero Sync](../architecture/xero-sync.md)
- [Finance](finance.md)
- [Environment Variables](../ENVIRONMENT.md)
- [Data Model](../DATA-MODEL.md)
