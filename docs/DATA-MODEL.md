# Data Model

Every table, grouped by the schema file that defines it (`lib/db/schema/`). Migrations are in `lib/db/migrations/` and are made with `pnpm db:generate` after changing a schema file.

Rules that hold for every table:

- **Studio:** every studio owned table has `studio_id`, and every query filters on it. The exceptions are listed under Sign In and are checked by `tests/isolation.test.ts`.
- **Money** is whole cents in integer columns, including GST unless the column name says otherwise.
- **Percentages** are basis points (`4000` is 40%).
- **Lengths** are millimetres.
- **Deleting a studio or a project** removes everything under it (cascading foreign keys).

```mermaid
erDiagram
  studios ||--o{ memberships : has
  users ||--o{ memberships : holds
  studios ||--o{ clients : has
  clients ||--o{ projects : commissions
  projects ||--o{ rooms : has
  rooms ||--o{ room_slots : needs
  room_slots ||--o{ slot_options : considers
  product_variants ||--o{ slot_options : offered_as
  suppliers ||--o{ products : sells
  products ||--o{ product_variants : comes_in
  product_variants ||--o{ price_snapshots : priced_over_time
  projects ||--o{ floor_plans : has
  projects ||--o{ renders : has
  projects ||--o{ presentations : shows
  presentations ||--o{ presentation_sections : contains
  presentations ||--o{ share_links : opened_by
  projects ||--o{ supplier_requests : orders
  suppliers ||--o{ supplier_requests : receives
  supplier_requests ||--o{ supplier_request_lines : lists
  projects ||--o{ invoices : bills_client
  supplier_requests ||--o| bills : billed_by
```

## Sign In (`auth.ts`)

Managed by Better Auth. These are shared across studios, so they have no `studio_id`.

| Table | Holds |
|---|---|
| `users` | A person: name, email, and `platform_role` (`super_admin` or empty) |
| `sessions` | Signed in sessions, fourteen day life |
| `accounts` | Required by Better Auth. Not otherwise used |
| `verifications` | One time codes, hashed, with expiry and attempts |
| `passkeys` | The public half of each passkey a person has added, with its name |
| `rate_limits` | Request counters, used by Better Auth and by `lib/security/rate-limit.ts` |

## Studio (`studio.ts`)

| Table | Holds |
|---|---|
| `studios` | A studio: name and slug |
| `memberships` | Which person is in which studio, and their role |
| `studio_branding` | Logo files and colours used on presentations, proposals and emails |
| `audit_log` | Who did what and when, for actions that matter |
| `support_requests` | Requests sent from the help centre |

## Projects (`projects.ts`)

| Table | Holds |
|---|---|
| `clients` | A client's contact details |
| `projects` | Name, stage, client, brief, scope, constraints, budget, whether the budget includes GST, target margin, client price policy, dates |
| `rooms` | A room in a project: name, size, budget, order |
| `documents` | An uploaded proposal, specification, plan or photo, with what AI read from it and its status |
| `proposals` | A client proposal written in the app, with its sections |

Stages are `brief`, `concept`, `selection`, `presentation`, `approved`, `ordering`, `complete`.

## Inspiration (`inspiration.ts`)

| Table | Holds |
|---|---|
| `inspiration_items` | One image, from a link, an upload, a Pinterest board, an AI concept or a room photo, with AI's description, tags, palette and its vector |
| `pinterest_boards` | A linked board and when it was last read |
| `style_profiles` | The written style summary for a project or a room, with its vector |

## Catalogue (`catalogue.ts`)

| Table | Holds |
|---|---|
| `suppliers` | Contact details, order email, trade account number, default trade discount, lead time |
| `supplier_credentials` | A trade portal login, encrypted |
| `pricing_rules` | A discount for one brand or category at a supplier, overriding the default |
| `products` | A product: supplier's id, name, brand, category, description, sizes, picture, style vector, when last seen, when it stopped being listed, and its look from its photo (type, whether it can be placed in a room, colours, materials, style words, a one line description, a look vector, when it was described) |
| `product_variants` | An option of a product (size, fabric, finish): code, retail price, trade price, availability |
| `price_snapshots` | Every price a variant has had, and where it came from |
| `scrape_configs` | How a supplier is imported: method, start pages, schedule, product limit, proxy on or off |
| `scrape_runs` | Each import: status, counts, and a log of what was read |

## Selections (`selection.ts`)

| Table | Holds |
|---|---|
| `room_slots` | Something a room needs ("Sofa"), its quantity, notes, and an optional client price of its own |
| `slot_options` | A product being considered for that item, with its style fit score, why it was suggested, and whether it is selected or locked |

Prices are not copied onto selections. Figures are worked out live from the catalogue by `lib/selection/queries.ts`, so a supplier price change shows straight away.

## Schemes (`schemes.ts`)

| Table | Holds |
|---|---|
| `room_schemes` | One proposed way to furnish a room: its batch (three proposed together), name, description, palette, materials, what the pieces should look like, the designer's request, status (proposing, ready, failed, chosen, set aside) |
| `scheme_pieces` | A piece of a scheme: name, product type, quantity, the product chosen (empty if nothing suits), locked, why it was chosen |
| `scheme_piece_options` | The products shortlisted for a piece, offered as swaps |

`renders.scheme_id` links a render to the scheme it shows. Choosing a scheme copies its pieces into `room_slots` and `slot_options`.

## Plans (`plans.ts`)

| Table | Holds |
|---|---|
| `floor_plans` | A plan: the uploaded file, its status, and its geometry as JSON (walls, openings, rooms, placed furniture, where the original image sits) |
| `plan_versions` | Every saved version of a plan's geometry |

The geometry format is defined and validated in `lib/plans/geometry.ts`.

## Renders (`renders.ts`)

| Table | Holds |
|---|---|
| `renders` | One render: the room, the starting image, notes, the instruction given to AI, the product references used, the result file, status, the render it is a version of, and for a single item change, which item |

## Presentations (`presentations.ts`)

| Table | Holds |
|---|---|
| `project_members` | Clients invited to a project, with a phone number for text notices |
| `presentations` | A presentation: title, opening message, draft or published |
| `presentation_sections` | Its screens in order: a note, the moodboard, a render, or a room's items |
| `share_links` | One time links: who for, a hash of the token, expiry, when used, when revoked |
| `presentation_sessions` | The viewing session a used link turns into |
| `presentation_events` | Opens and other activity, for the designer |
| `presentation_comments` | Comments, by clients, guests and the studio |
| `presentation_decisions` | Approvals and requests for changes, per section and per item |

## Ordering (`orders.ts`)

| Table | Holds |
|---|---|
| `supplier_requests` | A stock check or an order to one supplier: the email, purchase order number, status, and the token in its reply address |
| `supplier_request_lines` | A copy of each item as it was when the request was written, with what the studio expected to pay and the line's status |
| `email_messages` | Messages sent and replies received for a request |

## Accounting (`accounting.ts`)

| Table | Holds |
|---|---|
| `xero_connections` | A studio's link to Xero: organisation, encrypted tokens, and the chosen accounts, tax rates, bank account, tracking category and invoice design |
| `xero_links` | Which Xero contact a client or supplier is |
| `invoices`, `invoice_lines` | Client invoices: kind (deposit, progress, final), dates, total, amount paid, status, Xero ids, the payment page link |
| `bills`, `bill_lines` | Supplier bills, one per purchase order: supplier's invoice number, dates, total, amount paid, status, Xero ids |
| `payments` | Each payment Xero has recorded against an invoice or bill |
| `xero_sync_log` | What was sent to and read from Xero, and whether it worked |

Invoice and bill status values: `draft` (only here), `in_xero`, `approved` (bills only), `part_paid`, `paid`, `voided`.
