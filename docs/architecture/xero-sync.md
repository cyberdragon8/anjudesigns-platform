# Xero Sync

How Studio Anju connects to Xero, the studio's accounting system, and keeps invoices, bills and payments in step. All of the code is in `lib/xero/`, with thin routes under `app/api/xero/`, `app/api/webhooks/xero/` and `app/api/cron/xero-sync/`. The user facing flow is in [Invoices and Bills](../features/invoices-and-bills.md).

## Overview

```mermaid
flowchart LR
  subgraph App[Studio Anju]
    A[Money actions]
    S[lib xero sync]
    C[lib xero client]
    W[Webhook route]
    K[Daily cron route]
  end
  DB[(Postgres)]
  X[Xero API]

  A --> S
  S --> C
  C <--> X
  X -- signed change notice --> W
  W --> S
  K --> S
  S <--> DB
  C <--> DB
```

| Direction | What | When |
|---|---|---|
| Out | Contacts, client invoices, supplier bills, batch payments, card payments | When a person presses a button in the app |
| Back | Document status, amount paid, individual payments | Signed webhook, daily cron, and the refresh buttons |

One studio connects to one Xero organisation. Studio Anju never deletes or voids anything in Xero.

## File Map

| File | Role |
|---|---|
| `lib/xero/config.ts` | Endpoints, default scopes, `xeroMocked`, `xeroConfigured`, `xeroApp` |
| `lib/xero/oauth.ts` | The signed state cookie and the authorise address |
| `lib/xero/client.ts` | Token exchange and refresh, the `xero()` call wrapper, error types |
| `lib/xero/payloads.ts` | Pure: builds what is sent and parses what comes back |
| `lib/xero/drafts.ts` | Pure: invoice and bill line drafting |
| `lib/xero/sync.ts` | Everything that moves records: contacts, tracking, push, refresh, batch pay, card payments, sync log |
| `lib/xero/queries.ts` | Reads for the Money tab |
| `lib/xero/webhook.ts` | Webhook signature check and event parsing |
| `lib/xero/mock.ts` | A pretend Xero for local work and tests |

## Connecting

Xero uses OAuth 2. The studio admin is sent to Xero to approve access, and Xero sends them back with a code that is swapped for tokens.

```mermaid
sequenceDiagram
  participant U as Studio Admin
  participant App as Studio Anju
  participant X as Xero
  participant DB as Postgres

  U->>App: GET api xero connect
  App->>App: Check studio.manage_accounting
  App-->>U: Set signed state cookie and redirect to Xero
  U->>X: Approves access
  X-->>U: Redirect to api xero callback with code and state
  U->>App: GET api xero callback
  App->>App: Verify cookie signature, age and state
  App->>App: Same person and same studio as started
  App->>X: Exchange code for tokens
  App->>X: List connections
  App->>DB: Save encrypted tokens and organisation
  App-->>U: Redirect to accounting settings
```

- **State cookie.** `newState` makes a random nonce and a cookie holding the nonce, studio id, user id and time, signed with HMAC-SHA256 using `BETTER_AUTH_SECRET`. The cookie is `httpOnly`, limited to the `/api/xero` path, and lasts ten minutes. `readState` checks the signature in constant time, the age, and that the nonce equals the `state` Xero returned.
- **Same person.** The callback requires the signed in person to hold `studio.manage_accounting` and to be the same user in the same studio that started the flow.
- **Choosing the organisation.** The access token names the sign in event that produced it. The callback picks the connection with that event id, falling back to the first organisation.
- **Changing organisation.** Connecting a different organisation clears the account, tax, bank, tracking and branding choices, because they belong to one organisation.
- Outcomes are reported back to the settings page as `connected`, `expired`, `declined`, `failed`, `no-organisation` or `not-set-up`.

### Scopes

The default permission list asked of Xero is `openid profile email offline_access accounting.transactions accounting.contacts accounting.settings`. `offline_access` lets the app keep working without asking again. `XERO_SCOPES` replaces the list if Xero offers an app different permission names.

## Tokens

| Aspect | Behaviour |
|---|---|
| Storage | Access and refresh tokens are encrypted with `CREDENTIALS_KEY` through `lib/crypto/secret-box.ts` before being saved to `xero_connections` |
| Expiry | The access token expiry is saved a minute early so a token is never used in its last moments |
| Refresh | On demand, when the saved token has expired or Xero answers 401. Xero replaces the refresh token each time, so both are saved together |
| Race | If a refresh is refused, the row is read again. If another request refreshed a moment ago, its token is used |
| Reconnect | An `invalid_grant` answer marks the connection `needs_reconnect`. Actions then fail with a message asking a studio admin to connect again |
| Disconnect | The app asks Xero to remove the connection, then deletes the local row. Failing to reach Xero does not stop the local disconnect |

## The Call Wrapper

Every accounting call goes through `xero(studioId, method, path, body, options)` in `lib/xero/client.ts`.

- Adds the bearer token and the `Xero-tenant-id` header.
- Adds an `Idempotency-Key` header when given one, cut to 128 characters.
- Retries once after a 401 with a refreshed token.
- Retries once after a 429 when Xero asks for a wait of five seconds or less.
- Times out after 25 seconds.
- Turns refusals into messages a person can act on, preferring Xero's validation messages.

## Mapping

On the Accounting settings screen the admin chooses, from lists read live from their own organisation:

| Setting | Column | Used For |
|---|---|---|
| Sales account and tax rate | `sales_account_code`, `sales_tax_type` | Every client invoice line. Required |
| Purchases account and tax rate | `purchases_account_code`, `purchases_tax_type` | Every supplier bill line. Required |
| Bank account | `bank_account_id` | Batch payments to suppliers |
| Card payments account | `card_account_id` | Recording card payments, usually a clearing account |
| Tracking category | `tracking_category_name` | One option per project, so Xero reports can be split by project |
| Invoice design | `branding_theme_id` | The Xero branding theme on invoices |
| Approve invoices | `approve_invoices` | Whether invoices arrive approved or as drafts for the bookkeeper |

`saveMapping` rejects any value that is not in the organisation's own lists.

## Sending Documents

```mermaid
flowchart TD
  A[pushInvoice or pushBill] --> B[Connection must be connected]
  B --> C[ensureContact]
  C --> D{xero_links row exists}
  D -->|Yes| G[Use saved contact id]
  D -->|No| E[Search Xero by exact name]
  E -->|Found and not archived| F[Save link as matched]
  E -->|Not found| H[Create contact and save link]
  F --> G
  H --> G
  G --> I[trackingFor adds project option]
  I --> J[Build payload]
  J --> K[POST Invoices with idempotency key]
  K -->|Accepted| L[Save Xero id, status, payments]
  K -->|Refused or failed| M[Save sync_error and log]
```

### Contacts

`ensureContact` matches a client or supplier to a Xero contact once. It looks for a saved `xero_links` row, then searches Xero by exact name (quotes in the name are doubled so a name cannot break the filter), then creates the contact. Contact details are not kept in step after the first match.

### Payloads

| Document | Xero Type | Status Sent | Notes |
|---|---|---|---|
| Client invoice | `ACCREC` | `AUTHORISED` or `DRAFT` per the setting | Reference is the invoice title |
| Supplier bill | `ACCPAY` | `SUBMITTED`, or `AUTHORISED` when approved here | Invoice number is the supplier's own reference |

All line amounts are sent as GST inclusive in AUD. Amounts are integer cents here and are converted to decimals only at the boundary. A document that already has a Xero id is sent with that id, so Xero updates it.

### Idempotency

| Request | Key Built From |
|---|---|
| Contact create | Contact kind and local id |
| Invoice | Invoice id and its `updated_at` time |
| Bill | Bill id, whether it is the approved or submitted send, and `updated_at` |
| Batch payment | The date and the sorted bill ids |
| Card payment | The card payment id |

After a definite refusal (a 4xx answer) the document's `updated_at` is bumped, so the next try is a new request. After a timeout or server error it is left alone, so a retry carries the same key and Xero will not create the document twice if the first try got through.

### Tracking

`trackingFor` makes sure the project exists as an option of the chosen tracking category. If that fails for any reason other than a lost connection, the document is sent without tracking and a `tracking.skipped` entry is logged. A missing option would otherwise make Xero refuse the whole document.

## Reading Back

`refreshDocument` reads one invoice or bill from Xero, maps its state with `localStatus`, updates the row, and inserts any payments. `payments` is unique on studio and Xero payment id, so repeated reads add nothing.

| Xero State | Local Status |
|---|---|
| `VOIDED` or `DELETED` | `voided` |
| `PAID`, or amount paid covers the total | `paid` |
| Some amount paid | `part_paid` |
| Bill that is `AUTHORISED` | `approved` |
| Anything else | `in_xero` |

Three things trigger a read:

| Trigger | Route or Action | Scope |
|---|---|---|
| Webhook | `POST /api/webhooks/xero` | The documents named in the notice |
| Daily cron | `GET /api/cron/xero-sync` at 19:00 UTC, which is 5 am Brisbane time | Every open document for every connected studio |
| Button | `refreshFromXero` on a project, `checkXeroNow` in settings | Open documents for the project or studio |

"Open" means status `in_xero`, `approved` or `part_paid`. `refreshOpen` checks up to 150 invoices and 150 bills per run, and first pushes any card payments waiting to be recorded.

### The Webhook

Xero signs each notice with the app's webhook key: base64 of HMAC-SHA256 over the exact body. The route reads the raw body, verifies the `x-xero-signature` header in constant time against `XERO_WEBHOOK_KEY`, and answers 401 when it does not match. That refusal is also how Xero tests the address when the webhook is set up. Xero expects an answer within five seconds, so the route acknowledges at once and reads the changes back after the response, up to 200 events. Only `INVOICE` events are handled. The studio is found from the notice's tenant id.

## Batch Payments and Card Payments

- `payBills` creates one Xero batch payment for what is still owing on each approved bill, from the chosen bank account, then reads each bill back. Xero produces the bank file. The money moves when that file is loaded into the bank.
- `recordCardPayment` records a card payment against its invoice. See [Card Payments Architecture](card-payments.md).

## Sync Log and Errors

Every send, match, refresh change and failure writes a row to `xero_sync_log` with a plain message. The Accounting settings screen shows the latest 30 under Recent Activity. A failure is also saved on the invoice or bill as `sync_error`.

## Rate Limit

Sends from the Money tab are limited to 40 per person per minute through `lib/security/rate-limit.ts`, so a stuck button cannot use up the studio's Xero allowance.

## Mock Mode

`XERO_MOCK=1` outside production swaps every outgoing request for `mockXeroFetch` in `lib/xero/mock.ts`. It keeps what it is sent in memory and answers in Xero's shapes, including validation refusals and repeated idempotency keys. The connect route skips Xero's sign in page and returns straight to the callback. `POST /api/xero/mock-pay` marks a mock document paid and answers 404 unless mock mode is on. The mock is ignored in production.

## Not Built or Not Confirmed

- Attaching a supplier's invoice file to a Xero bill is not built.
- Keeping contact details in step after the first match is not built.
- Credit notes and refunds are not handled.
- Whether the integration has been run against a real Xero organisation is not confirmed in code. The tracking option call is the one most likely to differ from the published API, and it fails safe.

## Related

- [Invoices and Bills](../features/invoices-and-bills.md)
- [Finance](../features/finance.md)
- [Card Payments Architecture](card-payments.md)
- [Background Work](background-work.md)
- [Environment Variables](../ENVIRONMENT.md)
- [Data Model](../DATA-MODEL.md)
