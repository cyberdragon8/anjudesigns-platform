# What It Does

Each part of Studio Anju: what it is for, where to find it in the app, and where its code lives. The help centre inside the app (`content/help/`) explains each screen to the people using it. This document is for whoever maintains it.

## Finding Your Way Around

| Menu item | Address | Who sees it |
|---|---|---|
| Dashboard | `/dashboard` | Everyone |
| Projects | `/projects` | Studio |
| Clients | `/clients` | Studio |
| Presentations | `/portal` | Clients |
| Catalogue | `/catalogue` | Studio |
| Suppliers | `/suppliers` | Studio |
| Team | `/settings/team` | Studio admins |
| Branding | `/settings/branding` | Studio admins |
| Accounting | `/settings/accounting` | Studio admins |
| Security | `/settings/security` | Everyone |
| Help | `/help` | Everyone |

On a phone or an upright tablet the menu is behind a Menu button. Everything about one project hangs off its page, `/projects/[projectId]`.

## A Project From Start to Finish

| Stage | What happens | Where |
|---|---|---|
| Brief | Create the project, or upload the client's proposal and let AI draft the brief, rooms and budget for you to accept | Project page, Documents |
| Concept | Collect inspiration, agree a style | Inspiration, Moodboard |
| Selection | The AI proposes three schemes per room from real supplier products; choose one and fine tune it, then see budget and margin | Room Schemes, Selections |
| Presentation | Draw or upload the plan, make renders, build a presentation, send it | Floor Plans, Renders, Presentations |
| Approved | The client comments and approves | The presentation itself |
| Ordering | Check stock, send purchase orders, track delivery, invoice the client, record supplier bills | Ordering, Invoices and Bills |
| Complete | | |

## Projects, Clients, Rooms and Budget

- **For:** the record everything else hangs from.
- **Screens:** `/projects`, `/projects/new`, `/projects/[id]`, `/projects/[id]/edit`, `/clients`.
- **Code:** `app/(app)/projects/`, `lib/projects/`, `lib/pricing/budget.ts`, `lib/validation/projects.ts`.
- **Know this:** a budget is entered with or without GST and shown both ways. Room budgets can add up to more than the project budget, and the screen says so.

## Reading a Proposal and Writing One

- **For:** starting a project from a document the client or studio already has, and producing a branded proposal.
- **Screens:** Documents on the project page, `/projects/[id]/documents/[id]`, `/projects/[id]/proposal`.
- **Code:** `lib/documents/`, `lib/ai/extract-brief.ts`, `lib/ai/generate-proposal.ts`, the PDF route under `app/api/projects/`.
- **Know this:** PDF, Word and pasted text are accepted. What AI reads is a draft. Nothing is applied to the project until the designer accepts it, field by field if they wish.

## Inspiration, Style and Moodboard

- **For:** capturing the look the client wants.
- **Screens:** `/projects/[id]/inspiration`, `/projects/[id]/moodboard`.
- **Code:** `lib/inspiration/`, `lib/ai/analyse-image.ts`, `lib/ai/style-profile.ts`, `lib/ai/concept-image.ts`.
- **Know this:** images come from a web link, an upload, a public Pinterest board (re-read daily), an AI concept from a description, or a photo of the room as it is. AI describes each one. The style profile it drafts is what products are later matched against.

## Suppliers and Catalogue

- **For:** knowing what can be bought, at what price, and what the studio pays.
- **Screens:** `/suppliers`, `/suppliers/[id]`, `/catalogue`, `/catalogue/[id]`, `/catalogue/import`.
- **Code:** `lib/catalogue/`, `lib/scraping/`, `lib/pricing/trade.ts`, `workflows/scrape-supplier.ts`.
- **Know this:** a supplier has a default trade discount and optional rules by brand or category. Products arrive by website import (on a schedule if wanted), CSV price list, or by hand. A signed in trade portal import saves what it finds as trade prices. Pictures are copied into the studio's own storage. Every new or changed product is then looked at by AI from its photo (`lib/catalogue/looks.ts`, Claude Haiku): its type from a fixed list (`lib/catalogue/product-types.ts`), colours, materials, style words and a look vector. This runs at the end of every import and after manual or CSV adds, and a product is not proposed for any room until it is done. Swatches, samples, covers and spare parts are marked as never proposable.

## Room Schemes

- **For:** furnishing a room. The AI proposes, the designer chooses.
- **Screens:** `/projects/[id]/rooms/[roomId]/schemes` (three schemes side by side), `/projects/[id]/schemes/[id]` (fine tune one).
- **Code:** `lib/schemes/`, `lib/ai/schemes.ts`, `app/(app)/projects/scheme-actions.ts`, `components/schemes/`, `proposeSchemesWorkflow` in `workflows/jobs.ts`.
- **Know this:** proposing plans what the room needs and three distinct directions from the inspiration, brief and budget. For each direction every piece gets the closest looking real products of the right type (described, placeable, priced, in stock, not discontinued, fits the room), and the AI picks the best and three alternatives from that numbered list only. `lib/schemes/rules.ts` drops anything not offered and keeps the scheme within the room budget with the existing optimiser. A final AI review can swap pieces for their own alternatives. Each scheme is rendered from its products. The designer can swap, lock and re-pick. Choosing a scheme copies it into `room_slots` and `slot_options`, so Selections and everything after it work as before.

## Selections, Budget and Margin

- **For:** choosing what goes in each room and seeing what it means for the client's budget and the studio's margin.
- **Screen:** `/projects/[id]/schedule`.
- **Code:** `lib/selection/`, `lib/pricing/optimise.ts`, `lib/ai/suggest-slots.ts`, `lib/ai/rank-products.ts`, `components/selection/`.
- **Know this:** each room has items ("Sofa"). Each item has options, found by searching the catalogue or suggested by AI with a style fit score and a reason. One option is selected. **Show Me the Best Mix** proposes the selection with the most margin that stays inside every budget. The designer reviews it before applying, and locked items are never changed.

## Floor Plans and 3D

- **For:** understanding the space and checking that furniture fits.
- **Screens:** `/projects/[id]/plans`, `/projects/[id]/plans/[id]`, `/projects/[id]/plans/[id]/view`.
- **Code:** `lib/plans/`, `lib/ai/extract-plan.ts`, `components/plans/`.
- **Know this:** a plan is uploaded and redrawn by AI, or drawn by hand. The redraw is a starting point that must be checked: an image upload can be shown underneath for tracing. Selected furniture appears at true size and can be placed. The 3D view shows it from above or standing in a room. Every save is a version that can be restored. Curved walls are not supported.

## Renders

- **For:** showing the client what a room could look like.
- **Screens:** `/projects/[id]/renders`, `/projects/[id]/renders/[id]`.
- **Code:** `lib/renders/`, `lib/ai/render-room.ts`, `components/renders/`.
- **Know this:** a render only shows real products: a scheme's pieces, or the room's chosen products that can still be bought. A room with none cannot be rendered. Each product's supplier photo is sent straight after its name, up to twelve, and the AI is told to add nothing that is not listed. A render starts from a photo of the room, a view captured from the 3D plan, or a description. One item can be changed in a finished render without redoing the rest. Every render carries a caption saying it is indicative.

## Client Presentations

- **For:** presenting the work and collecting decisions.
- **Screens:** `/projects/[id]/presentations` (builder), `/present/[token]` (one time link), `/present/view/[id]` (the presentation), `/portal` (a client's list).
- **Code:** `lib/presentations/`, `app/present/`, `components/presentations/`.
- **Know this:** a presentation is built from notes, the moodboard, renders and a room's items at client prices. Clients are invited by email, or sent a one time link that needs no account. They comment and approve or ask for changes per screen and per item. The designer is told straight away. It runs full screen and can be added to an iPad's home screen. Item approvals store the variant, product name and client price shown (`presentation_decisions.variant_id`, `product_name`, `client_price_cents`); a later swap or price change is flagged "Changed Since Approval" in the builder and the deck (`lib/presentations/summary.ts`). The deck has a Contents grid, keeps the screen in `?s=`, a pinch zoom lightbox, a before and after slider for renders made from a room photo, an item quick view, and a closing summary with Approve Everything Shown. Publishing stores copies of the product pictures shown. Removing a section, client access, a one time link, an option or a discount rule asks to confirm first.

## Ordering

- **For:** turning approved selections into orders.
- **Screens:** `/projects/[id]/orders`, `/projects/[id]/orders/[id]`.
- **Code:** `lib/orders/`, `app/(app)/projects/order-actions.ts`, `lib/ai/draft-supplier-email.ts`.
- **Know this:** selections are grouped by supplier. A stock check email never shows prices. The supplier's reply is filed on the request. A purchase order gets a number and a PDF. Each line is tracked from requested to delivered.

## Invoices and Bills

- **For:** getting paid and paying suppliers, through Xero.
- **Screens:** `/projects/[id]/money`, `/settings/accounting`.
- **Code:** `lib/xero/`, `app/(app)/projects/money-actions.ts`.
- **Know this:** deposit, progress and final invoices are worked out from the selections at client prices. A supplier bill is recorded against a purchase order. Bills are approved by a studio admin and can be paid in a batch. Payments recorded in Xero show on the project. Not yet proven against real Xero.

## Team, Branding and Security

- **Team** (`/settings/team`): invite designers and admins, change roles, remove access. The last admin cannot be removed.
- **Branding** (`/settings/branding`): logos and colours for presentations, proposals and emails.
- **Security** (`/settings/security`): each person's own passkeys.

## Help and Support

- **Screens:** `/help`, `/help/[slug]`, `/help/support`.
- **Code:** `content/help/` (articles and `registry.ts`), `lib/help/tips.ts` (tooltips).
- **Know this:** clients see only articles written for them. A support request is saved and emailed to `SUPPORT_EMAIL`.

## Not Built

See [STATUS.md](STATUS.md).
