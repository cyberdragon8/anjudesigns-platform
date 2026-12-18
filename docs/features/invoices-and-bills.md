# Invoices and Bills

The Money tab of a project is where the studio invoices its client and records what suppliers charge. Drafts are made here, sent to Xero (the studio's accounting system), and their status and payments are read back.

## What It Does

- **Client invoices** come in three kinds: `deposit`, `progress` and `final`. Amounts are worked out from the project's selections at client prices, including GST.
- **Supplier bills** are recorded against a sent purchase order, using the number and total on the supplier's own invoice.
- A draft lives only in Studio Anju. Sending it creates or updates the document in Xero.
- A studio admin approves a bill for payment, and can pay several approved bills in one Xero batch payment.
- Payments recorded in Xero show on the project, through a webhook, a daily check and a refresh button.
- The page also shows the project's planned and actual figures: invoiced, received, billed, paid, still to invoice, and margin.

Clients never see this page. Issued invoices are shown to the client on their home page. See [Client Portal](client-portal.md).

## User Flow

```mermaid
flowchart TD
  A[Selections with client prices] --> B[Create invoice draft]
  B --> C[Send to Xero]
  C --> D[Client pays in Xero or by card]
  D --> E[Status and payments read back]
  F[Sent purchase order] --> G[Record supplier bill draft]
  G --> H[Send to Xero for approval]
  H --> I[Studio admin approves]
  I --> J[Pay approved bills in a batch]
  J --> E
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/money` | Invoices, bills, payments and project figures | Studio with `projects.manage` and `projects.view_costs` |
| `/settings/accounting` | Xero connection, account mapping, invoice defaults, recent activity | Studio admin with `studio.manage_accounting` |
| `/finance` | Studio wide figures | Studio with `projects.view_costs` |
| `/api/webhooks/xero` | Xero change notices | Signed webhook only |
| `/api/cron/xero-sync` | Daily check of open documents | Vercel Cron with `CRON_SECRET` |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/money-actions.ts` | `createInvoice`, `sendInvoiceToXero`, `deleteInvoice`, `createBill`, `sendBillToXero`, `approveBill`, `deleteBill`, `payApprovedBills`, `refreshFromXero` |
| `lib/xero/drafts.ts` | Pure: `draftInvoice` and `draftBill` work out the lines |
| `lib/xero/queries.ts` | Invoiceable items, project money, orders awaiting a bill |
| `lib/xero/sync.ts` | `pushInvoice`, `pushBill`, `refreshDocument`, `refreshOpen`, `payBills` |
| `lib/xero/payloads.ts` | Pure: what is sent to Xero, how answers are read, `localStatus`, `reconcile` |
| `lib/validation/accounting.ts` | Zod schemas for new invoices and bills |
| `lib/finance/settings.ts` | Default payment terms and deposit percentage |

## Data Touched

| Table | How It Is Used |
|---|---|
| `invoices` | `kind`, `status`, `title`, dates, `total_cents`, `amount_paid_cents`, Xero id, number, status and online payment address, `sync_error` |
| `invoice_lines` | Description, quantity, unit amount including GST, optional link to a `room_slots` row |
| `bills` | Supplier, purchase order, the supplier's reference, dates, totals, Xero ids, `sync_error` |
| `bill_lines` | Description, quantity, unit amount |
| `payments` | Each payment Xero has recorded against an invoice or bill, unique per Xero payment id |
| `supplier_requests`, `supplier_request_lines` | The purchase order a bill is for, and its lines |
| `xero_connections`, `xero_links`, `xero_sync_log` | Connection, contact matches, and the log of what was sent |
| `studio_finance_settings` | Payment terms and the suggested deposit |
| `card_payments` | Card payments not yet recorded in Xero are added to the amount paid |
| `audit_log` | Created, sent, approved, deleted, batch payment |

## Permissions

| Action | Required |
|---|---|
| Open the Money tab, create, send, delete, refresh | `projects.manage` and `projects.view_costs` |
| Approve a bill for payment | Also `studio.manage_accounting` |
| Pay approved bills | Also `studio.manage_accounting` |
| Connect Xero and choose accounts | `studio.manage_accounting` |

In the current role table, designers can draft and send. Only studio admins approve and pay.

## How It Works

### Drafting an Invoice

`createInvoice` needs the project to have a client. It reads the selected items at client prices and every earlier invoice that is not voided, drafts included.

| Kind | Lines | Rule |
|---|---|---|
| Deposit or progress, by percentage | One line for that share of the selected total | Must be more than zero and no more than what is left to invoice |
| Deposit or progress, by amount | One line for the amount | Same |
| Final | One line per selected item, then one negative line "Less amounts already invoiced" | The total is what is left to invoice |

The issue date is today in Brisbane. The due date cannot be in the past. The form's defaults come from the studio's finance settings: 14 day terms and a 50 percent deposit until the studio saves its own.

### Drafting a Bill

`createBill` requires a sent purchase order from the same project with no bill yet. `draftBill` uses the order's own lines when every line has a cost, and adds one more line for any difference from the supplier's total, labelled "Freight and other charges" or an adjustment. Otherwise the bill is a single line for the total. A purchase order can have one bill only, enforced by a unique index.

### Xero Invoice and Payment Sync

```mermaid
sequenceDiagram
  participant D as Designer
  participant App as Studio Anju
  participant DB as Postgres
  participant X as Xero
  participant C as Client

  D->>App: sendInvoiceToXero
  App->>DB: Rate limit check for this person
  App->>X: Find contact by name or create it
  App->>X: Add project as tracking option if configured
  App->>X: POST invoice with idempotency key
  X-->>App: Invoice id, number and status
  App->>DB: Save Xero id, status and online payment address
  C->>X: Pays the invoice
  X->>App: Webhook with signed body
  App->>App: Verify signature and acknowledge
  App->>X: GET the invoice
  X-->>App: Status, amount paid and payments
  App->>DB: Update status and insert payments
  Note over App,X: The daily cron and the refresh button run the same read
```

- A document that already has a Xero id is updated, never recreated.
- Each send carries an idempotency key built from the document id and its last updated time. After a definite refusal the time is bumped so the next try is a new request. After a timeout it is left alone, so Xero will not create the document twice if the first try got through.
- Whether an invoice arrives approved or as a draft for the bookkeeper is a studio setting. An approved invoice has an online page where the client can view and pay, and that address is saved.
- A bill arrives awaiting approval. `approveBill` sends it again as approved.
- Failures are saved on the document as `sync_error` and written to `xero_sync_log`.

Full detail is in [Xero Sync](../architecture/xero-sync.md).

### Statuses

| Status | Meaning |
|---|---|
| `draft` | Only in Studio Anju |
| `in_xero` | Sent to Xero, waiting on approval or payment |
| `approved` | Bills only: approved to pay |
| `part_paid` | Some money received or paid |
| `paid` | Paid in full |
| `voided` | Voided or deleted in Xero |

### Batch Payment

`payApprovedBills` takes up to 50 bill ids, keeps those that are approved in this project, and calls `payBills`. That needs a bank account chosen in accounting settings. One Xero batch payment is created for what is still owing on each bill. Xero records them as paid and produces the bank file. The money itself moves when that file is loaded into the bank.

### Refreshing

`refreshFromXero` checks every invoice and bill on the project that is still open, up to 150 of each. Card payments waiting to be recorded are pushed first, so what is read back already includes them.

## Edge Cases and Limits

- Sends to Xero are limited to 40 per person per minute.
- Only a draft can be deleted here. To cancel a document that is in Xero, void it in Xero, and the status follows.
- An invoice cannot be created for more than is left to invoice on the project.
- A project with no client cannot be invoiced.
- If the tracking option cannot be added in Xero, the document is still sent without tracking and the reason is logged.
- When Xero stops accepting the saved connection, actions fail with a message to reconnect in Accounting settings.
- Amounts are integer cents here and decimals in Xero. Conversion is in `lib/xero/payloads.ts`.
- Attaching the supplier's own invoice file to a Xero bill is not built.
- Xero has been built against Xero's published API and a pretend Xero used in tests. Whether it has since been run against a real organisation is not confirmed in code.

## Related

- [Xero Sync](../architecture/xero-sync.md)
- [Card Payments](card-payments.md)
- [Finance](finance.md)
- [Ordering](ordering.md)
- [Client Portal](client-portal.md)
- [Selections and Budget](selections-and-budget.md)
- [Pricing Engine](../architecture/pricing-engine.md)
- [Glossary](../reference/glossary.md)
- [Data Model](../DATA-MODEL.md)
