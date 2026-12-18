# Selections and Budget

Selections is where the designer decides what goes in each room and sees what that means for the client's budget and the studio's margin. Each room has items (called slots in the code), such as "Sofa" or "Pendant Light". Each item has product options, and at most one option is selected. The screen shows spend against budget, margin against target, and whether each product would arrive in time. It also produces the furniture and finishes schedule as a PDF.

The furniture, fixtures and equipment schedule (FF&E schedule) is the industry name for this list of selected items.

## What It Does

- Lists the items each room needs, with quantity, search words, notes and an optional exact client price.
- Suggests items for a room with AI, for the designer to tick.
- Finds product options for an item by matching the catalogue against the room's style, with a fit score and a reason for each.
- Lets the designer search the catalogue and add an option by hand.
- Selects one option per item, and optionally locks it.
- Shows client price, trade cost and margin per option and per room, and totals against the project budget and target margin.
- Proposes the mix of options with the most margin that stays inside every budget ("Show Me the Best Mix"), for the designer to review before applying.
- Warns when a product is discontinued, out of stock, unpriced, or would arrive after the project's target date.
- Downloads the schedule as a PDF in a client, studio or trade copy.

## User Flow

```mermaid
flowchart TD
  A[Open Selections on a project] --> B{Room has items}
  B -- No --> C[Add an item or ask AI to suggest items]
  C --> D[Tick the suggestions to add]
  B -- Yes --> E[Find options for an item]
  D --> E
  E --> F[Review options with fit score and reason]
  F --> G[Select one option]
  G --> H{Keep it whatever the optimiser says}
  H -- Yes --> I[Lock the selection]
  H -- No --> J[Leave unlocked]
  I --> K[Show Me the Best Mix]
  J --> K
  K --> L[Preview the changes]
  L --> M{Apply}
  M -- Yes --> N[Selections updated]
  M -- No --> O[Nothing changes]
  N --> P[Download the schedule PDF]
```

A room can also be filled in one step by choosing an AI scheme. See [Room Schemes](room-schemes.md).

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/schedule` | Selections | Studio Admin, Designer |
| `/api/projects/[projectId]/schedule-pdf` | Schedule PDF for the project or one room | Studio team, and invited clients for the client copy only |

Address options for the PDF route:

| Option | Values | Meaning |
|---|---|---|
| `copy` | `client` (default), `studio`, `trade` | Which copy to produce |
| `room` | A room id | Limit the schedule to one room |
| `suppliers` | `1` or `0` | Name suppliers, or hide them. Ignored for clients |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/[projectId]/schedule/page.tsx` | The Selections screen |
| `app/(app)/projects/selection-actions.ts` | `saveSlot`, `deleteSlot`, `suggestRoomSlots`, `addSuggestedSlots`, `findOptions`, `searchCatalogue`, `addOption`, `chooseOption`, `removeOption`, `previewOptimise`, `applyOptimise` |
| `components/selection/` | `room-items.tsx`, `optimise-panel.tsx`, `download-schedule.tsx` |
| `lib/selection/queries.ts` | `loadSchedule` (everything on the schedule with live prices), `getSlot`, `findCandidates` |
| `lib/selection/figures.ts` | Client price, margin and totals |
| `lib/selection/lead-time.ts` | Arrival check against the target date |
| `lib/pricing/optimise.ts` | The best margin within budget solver |
| `lib/pricing/budget.ts` | Budget summary |
| `lib/ai/suggest-slots.ts`, `lib/ai/rank-products.ts`, `lib/ai/embed.ts` | AI steps |
| `lib/validation/selection.ts` | Shared zod schemas and the minimum fit options |
| `lib/schedules/` | `load.ts`, `build.ts`, `document.ts`, `pdf.tsx` for the schedule PDF |
| `app/api/projects/[projectId]/schedule-pdf/route.ts` | PDF download route |

## Data Touched

| Table | How It Is Used |
|---|---|
| `room_slots` | One row per item a room needs, with `quantity`, `search_terms`, `notes` and `sell_override_cents` |
| `slot_options` | One row per product option for an item, with `fit_score`, `reason`, `source` (`ai` or `manual`), `selected` and `locked`. Unique on item and product option |
| `products`, `product_variants`, `suppliers`, `pricing_rules` | Read for prices, trade cost, lead time and availability |
| `style_profiles` | Read for the style vector and style summary |
| `projects`, `rooms` | Read for budgets, sell policy, target margin, target date and room size |
| `presentation_decisions`, `presentations`, `supplier_request_lines`, `supplier_requests` | Read by `lib/schedules/load.ts` so the schedule PDF can show whether an item is approved or ordered |
| `audit_log` | Item added or removed, options found, option chosen or cleared, optimiser applied |

## Permissions

| Action | Permission |
|---|---|
| Everything on the Selections screen | `projects.manage` |
| Type an exact client price on an item | `projects.view_costs` as well. Without it the field is ignored on save |
| Studio copy of the schedule PDF | `projects.manage` and `projects.view_costs` |
| Client and trade copies | `projects.manage` |
| Client copy, for a client | Membership of the project in `project_members`. Supplier names are never shown |

Studio Admins and Designers hold `projects.manage` and `projects.view_costs`.

## How It Works

### Items and Options

`saveSlot` adds or edits an item. Quantity is 1 to 200. `chooseOption` clears selection and lock on every option of the item, then selects the chosen one, so at most one option is ever selected. Passing no option clears the selection. `addOption` adds a product by hand with source `manual`, a fit score of 85 and the reason "Added by the designer."

`loadSchedule` reads every room, item and option for a project and prices each option live through `optionFigures`. Nothing is stored as a total. A price change in the catalogue shows on the schedule the next time it loads.

### Client Price, Cost and Margin

Each option shows three figures, all for one unit:

| Figure | Meaning |
|---|---|
| Client price | Including GST. From the item's exact price when set, otherwise the project's sell policy: retail, trade cost plus a markup, or retail less a discount |
| Trade cost | Including GST. A saved trade price, then a brand rule, then a category rule, then the supplier's default discount |
| Margin | Client price less trade cost, both before GST |

The screen totals spend on the same GST basis as the project budget, and compares the achieved margin percentage with the project's target. Full rules and a worked example are in [Pricing Engine](../architecture/pricing-engine.md).

### Recommendation and Budget Optimisation

```mermaid
sequenceDiagram
  participant D as Designer
  participant A as selection-actions
  participant AI as AI Gateway
  participant DB as Postgres
  participant O as optimise
  D->>A: suggestRoomSlots
  A->>AI: Room, brief, scope, constraints, style summary, existing items
  AI-->>A: Up to 12 suggested items
  A-->>D: Suggestions to tick
  D->>A: addSuggestedSlots
  A->>DB: Insert room_slots
  D->>A: findOptions for one item
  A->>DB: Load the style profile vector
  A->>AI: Embed item name and brief when there is no profile
  A->>DB: findCandidates by words and vector distance, up to 24
  A->>AI: rankProducts with the candidates
  AI-->>A: Up to 8 picks with score and reason
  A->>DB: Upsert slot_options with source ai
  D->>A: previewOptimise with a minimum fit
  A->>DB: loadSchedule
  A->>O: Rooms, items, buyable options, budgets
  O-->>A: Choices, unfilled items, spend and margin
  A-->>D: List of changes, nothing saved
  D->>A: applyOptimise
  A->>DB: loadSchedule again
  A->>O: Solve again from current prices
  A->>DB: Update slot_options selections
```

#### Suggesting Items

`suggestRoomSlots` sends the room name, type and size, the project brief, scope and constraints, the style summary and the names of items already listed to the `writing` model. It returns up to twelve items with a quantity and search words. Nothing is added until the designer ticks items and `addSuggestedSlots` saves them.

#### Finding Options

`findOptions` works in three steps:

1. **Style vector.** The room's style profile vector is used, or the project's when the room has none. With no profile, the item name, search words and brief are embedded instead, and the result carries a note that matches were made on the brief alone.
2. **Candidates.** `findCandidates` returns up to 24 current, priced, in stock products from active suppliers whose name or category contains a word from the item's name, ordered by distance between the product's text vector (`products.embedding`) and the style vector. Products wider or deeper than the room's longest wall are left out. Unknown sizes are kept. When the item's name finds nothing, its search words are tried.
3. **Ranking.** `rankProducts` sends the candidates with the room, notes, style profile and brief to the `writing` model, which returns up to eight picks, each with a fit score from 0 to 100 and a one sentence reason.

The picks are saved as options with source `ai`. Nothing is selected for the designer.

Note the difference from room schemes: Selections matches on the product's words (`embedding`), while schemes match on the product's look from its photo (`look_embedding`).

#### Best Mix

`previewOptimise` and `applyOptimise` both call `runOptimiser`, which builds the solver's input from the live schedule:

- Only options that can be bought are offered: priced, in stock and not discontinued. A locked selection is always kept.
- Client prices are converted to the budget's GST basis.
- Margin is before GST. Fit is the option's fit score.
- The designer chooses a minimum style fit of Any, 50, 60, 70 or 80.

The solver fills as many items as it can, then earns the most margin, without going over any room budget or the project budget. The preview lists each change (room, item, from, to), any items left unfilled, and the margin before and after. `applyOptimise` solves again from current data so what is applied is correct even if prices changed since the preview. Applied selections are left unlocked.

When locked items alone cost more than the budget, the action answers that the locked items already cost more than the budget.

### Lead Time

Each option shows the supplier's lead time in days. `arrivalCheck` adds that lead time to today's date in Brisbane and compares it with the project's target date. An option that would arrive late shows the estimated arrival date. Nothing is flagged when the lead time or target date is unknown.

### Schedule PDF

`loadScheduleLines` gathers every selected item. `shapeSchedule` in `lib/schedules/build.ts` then removes whatever a copy may not show before anything is drawn, so a client copy cannot carry trade cost or margin even by mistake.

| Copy | Client Prices | Trade Cost and Margin | Supplier Names |
|---|---|---|---|
| Client | Yes | No | Hidden unless the studio asks for them |
| Studio | Yes | Yes | Yes |
| Trade | No | No | Shown unless the studio hides them |

Each line carries a status of Selected, Approved or Ordered. Ordered beats approved, and approved beats selected. An approval only counts while the item is still the product the client approved.

## Edge Cases and Limits

- **No budget set.** The optimiser still runs and maximises margin with no cap.
- **Room budgets can exceed the project budget.** The budget summary flags it. The optimiser honours both limits.
- **Items with no options** are ignored by the optimiser and are not reported as unfilled.
- **Discontinued or out of stock options** stay on the item with a warning. They are never chosen by the optimiser unless locked and selected.
- **An option with no price** shows "No price" and is left out of totals.
- **Deleting an item** removes its options, because `slot_options.slot_id` cascades.
- **Catalogue has nothing matching.** `findOptions` returns a message suggesting different search words or more suppliers.
- **AI failure.** Suggest and find return a plain "try again in a moment" message. Nothing is changed.
- **Mock mode.** With `AI_MOCK=1` outside production, ranking returns the first six candidates with fixed scores.

## Related

- [Room Schemes](room-schemes.md)
- [Catalogue](catalogue.md)
- [Pricing Engine](../architecture/pricing-engine.md)
- [Presentations and Approvals](presentations-and-approvals.md)
- [Ordering](ordering.md)
- [Invoices and Bills](invoices-and-bills.md)
- [Floor Plans and 3D](floor-plans-and-3d.md)
- [AI Architecture](../architecture/ai.md)
- [Glossary](../reference/glossary.md)
- [Data Model](../DATA-MODEL.md)
