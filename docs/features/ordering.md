# Ordering

Ordering turns a project's selections into emails to suppliers: a stock check (an availability request) or a purchase order. Each request keeps its own copy of the items, the conversation with the supplier, and a status per line from asked through to delivered.

## What It Does

- Selected items are grouped by supplier. The designer starts a request to one supplier at a time.
- There are two kinds of request. An `availability` request asks about stock and lead times and never shows prices. An `order` request is a purchase order with the studio's expected cost per item.
- A purchase order gets the next number for the studio in the form `PO-2026-0001`, and a PDF that is attached to the email.
- The email starts from standard wording. If the designer adds notes, AI adapts the wording while keeping every item, quantity, price and number.
- Nothing is sent until the designer reviews the draft and presses send.
- A supplier's reply by email is filed on the request automatically when inbound email is set up. Otherwise the designer can paste the reply in.
- Each line is tracked: Asked, In Stock, On Back Order, Not Available, Ordered, Delivered.
- Sending the first purchase order moves the project to the Ordering stage.

## User Flow

```mermaid
flowchart TD
  A[Selections grouped by supplier] --> B[Start a stock check or an order]
  B --> C[Draft email written]
  C --> D[Designer reviews and edits]
  D --> E[Send to supplier]
  E --> F{Supplier replies}
  F -->|By email to the reply address| G[Reply filed on the request]
  F -->|Elsewhere| H[Designer pastes the reply]
  G --> I[Mark each line]
  H --> I
  I --> J{Was it a stock check}
  J -->|Yes| K[Start an order from the lines in stock]
  J -->|No| L[Track to delivered and close]
  K --> C
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/orders` | Selections by supplier and the list of requests | Studio with `projects.manage` and `projects.view_costs` |
| `/projects/[projectId]/orders/[requestId]` | One request: the email, lines, conversation | Same |
| `/api/orders/[requestId]/pdf` | Purchase order PDF download | Same. Orders with a PO number only |
| `/api/webhooks/resend-inbound` | Receives supplier replies from the mail provider | Signed webhook only |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/order-actions.ts` | All ordering server actions |
| `lib/orders/compose.ts` | Pure helpers: standard wording, PO numbers, reply address, quoted reply stripping, labels. Unit tested in `tests/orders.test.ts` |
| `lib/orders/queries.ts` | Selected items by supplier, request lists and detail |
| `lib/orders/load.ts` | `loadProjectForOrders`, the page guard |
| `lib/orders/po-pdf.tsx` | Renders the purchase order PDF |
| `lib/orders/webhook.ts` | Verifies the inbound webhook signature |
| `lib/ai/draft-supplier-email.ts` | AI adaptation of the standard email |
| `app/api/webhooks/resend-inbound/route.ts` | Files inbound replies |
| `lib/validation/orders.ts` | Zod schemas |

## Data Touched

| Table | How It Is Used |
|---|---|
| `supplier_requests` | One row per request: `kind`, `status`, `po_number`, subject, body, `to_email`, `reply_token`, `sent_at` |
| `supplier_request_lines` | A copy of each item as it was when the request was written, with `unit_cost_cents` and a `status` |
| `email_messages` | The conversation: `direction` of `out` or `in`, addresses, subject, text, and the provider's message id |
| `suppliers` | Name, contact, order email, account number |
| `room_slots`, `slot_options`, `product_variants`, `products` | Read to group the current selections by supplier |
| `projects` | Name and site address for the PDF. `stage` moves to `ordering` when an order is sent |
| `bills` | A sent order can later have one supplier bill recorded against it. See [Invoices and Bills](invoices-and-bills.md) |
| `audit_log` | `order.request_drafted`, `order.request_sent` |

## Permissions

Ordering shows what the studio pays suppliers, so it needs two permissions. Every action calls `requirePermission("projects.manage")` and then requires `projects.view_costs`. The pages redirect to the project overview without it, and the Ordering tab is hidden. In the current role table both studio admins and designers hold both permissions, and clients hold neither.

## How It Works

### Drafting

`startRequest` reads the project's selected items for the chosen supplier. With "locked only" ticked, only locked selections are included, which covers everything a client has approved. For an order, `nextPoNumber` takes the highest existing number for the current year in the studio and adds one.

`standardDraft` writes the starting email. The stock check lists items without prices and asks for stock, lead time and trade price. The order lists items with the expected cost each and asks the supplier to confirm totals and delivery. `draftSupplierEmail` then adapts the wording to the designer's notes using the writing model. It is skipped when there are no notes or when `AI_MOCK` is on, and if it fails the standard wording is used, so a request can always be made.

The lines are copied onto the request. Later changes to the project do not rewrite a request's history.

`startOrderFromRequest` builds a draft purchase order from the lines of a stock check that were marked In Stock, addressed to wherever the stock check went.

### Sending and Replies

```mermaid
sequenceDiagram
  participant D as Designer
  participant App as Studio Anju
  participant DB as Postgres
  participant R as Mail Provider
  participant S as Supplier

  D->>App: startRequest
  App->>DB: Insert request with reply token and copied lines
  D->>App: sendRequest after review
  App->>App: Build reply address from the token
  App->>R: Send email with reply address and PO PDF for orders
  R-->>S: Email arrives
  App->>DB: Mark sent, store outgoing message
  S->>R: Replies to the reply address
  R->>App: POST resend-inbound webhook
  App->>App: Verify signature and timestamp
  App->>DB: Find request by token in the address
  App->>DB: Insert inbound message once per provider id
  App->>DB: Set status to replied
  App->>R: Notify the designer by email
  D->>App: Mark each line In Stock or otherwise
```

- The reply address is `orders+<token>@<INBOUND_EMAIL_DOMAIN>`. Without `INBOUND_EMAIL_DOMAIN` the reply-to is the designer's own email, and replies are not filed automatically. `sendRequest` reports whether replies are tracked.
- If the email fails to send, nothing changes and the designer is told to try again.
- For an order, every line becomes Ordered on send, and the project stage advances.

### The Inbound Webhook

`/api/webhooks/resend-inbound` refuses any request without a valid signature. The mail provider signs in the Svix style: HMAC-SHA256 over the message id, timestamp and body, using `RESEND_WEBHOOK_SECRET`. A timestamp more than five minutes from now is rejected, so a captured request cannot be replayed later. Signatures are compared in constant time.

The route then reads the `to` and `cc` addresses, finds the 24 character token, and looks up the request. An unknown address or a draft request is acknowledged and ignored. The quoted earlier message is stripped from the reply. `email_messages.provider_id` is unique, so a delivery that arrives twice is stored once. The designer who created the request is emailed with the reply and a link.

### Pasted Replies

`addPastedReply` records a reply the supplier gave somewhere else, such as by phone. It is stored as an inbound message with the designer named in the subject, and sets the status to replied.

### Statuses

| Request Status | Meaning |
|---|---|
| `draft` | Not sent. Can be edited or deleted |
| `sent` | Sent, waiting for a reply |
| `replied` | The supplier has replied |
| `closed` | Closed by the designer. Reopening returns it to `replied` or `sent` |

| Line Status | Label |
|---|---|
| `requested` | Asked |
| `available` | In Stock |
| `backordered` | On Back Order |
| `unavailable` | Not Available |
| `ordered` | Ordered |
| `delivered` | Delivered |

## Edge Cases and Limits

- A sent request cannot be edited or deleted. It is kept as a record. Only drafts can be deleted.
- Line statuses can only be set after the request is sent.
- An order can only be started from a stock check with at least one line marked In Stock.
- The AI is instructed never to mention the studio's client by name, retail prices or margins, and to keep the item list exactly.
- Setting a line status stamps the request's `updated_at`, which lets the inbox show a back order as new.
- The field names read from the inbound payload (`to`, `cc`, `from`, `subject`, `text`, `email_id`) follow the provider's documentation. Whether they match a real delivery is not confirmed in code.
- A reply with no plain text is stored with a note to open it in the mail provider.
- PO numbers are worked out by reading existing numbers, not by a database sequence. The schema has no uniqueness constraint on `po_number`, so two orders drafted at the same moment could be given the same number.

## Related

- [Invoices and Bills](invoices-and-bills.md)
- [Selections and Budget](selections-and-budget.md)
- [Suppliers](suppliers.md)
- [Dashboard and Inbox](dashboard-and-inbox.md)
- [Email and SMS](../architecture/email-and-sms.md)
- [AI Architecture](../architecture/ai.md)
- [Environment Variables](../ENVIRONMENT.md)
- [Data Model](../DATA-MODEL.md)
