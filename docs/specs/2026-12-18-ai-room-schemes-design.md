# AI Room Schemes: Design

Agreed with Mark on 18 December 2026.

## Goal

The designer does not pick furniture piece by piece. For each room the AI reads the project's inspiration and proposes two or three complete schemes, each furnished only with real products that the studio's suppliers have for sale. The designer compares the schemes, fine tunes the chosen one and approves it. Nothing in a scheme or its render is invented: every piece is a catalogue product with a supplier, a price and a photo.

## The Designer's Flow

1. Add inspiration to the project as now: Pinterest boards, uploaded images, links, photos of the room. The style profile is drafted from them as now.
2. Open a room and choose **Propose Schemes**.
3. A minute or two later the room shows three schemes side by side, for example "Warm Minimal", "Coastal Linen", "Soft Modern". Each has a render, a short description tied to the inspiration, the pieces with their photos, and the total client price, trade cost and margin against the room budget.
4. The designer opens a scheme and can, for any piece:
   - swap it for one of the alternatives the AI shortlisted,
   - lock it, then ask the AI to re-pick everything that is not locked,
   - give a direction in words, such as "warmer timber" or "cheaper rug", and have that piece or the whole scheme re-picked.
5. Each change can be re-rendered. A single changed piece uses Change One Item so the rest of the picture stays.
6. **Choose This Scheme** writes the pieces into the room's schedule as selected products. From there the schedule, client presentation, approvals, supplier orders and Xero work as they do today.

## What Has to Be Built

### 1. Knowing What Each Product Looks Like

Today the catalogue has names, prices, photos and some sizes, but 11,206 of 13,570 products have no category and none has a colour or material. Matching products to inspiration by name alone is weak.

A one off pass looks at every product photo with a vision model and records:

- **Product type** from a fixed list (bed, bedside table, sofa, armchair, dining chair, coffee table, rug, pendant light, table lamp, floor lamp, mirror, artwork, cushion, throw, paint, flooring, tile and so on, about 50 in all). Swatches, samples, covers and spare parts are marked as not placeable.
- **Colours**, **materials** and **style words** (for example oak, boucle, travertine; organic, mid century, coastal).
- A one line **visual description**, turned into a vector for similarity matching.

New and changed products are described when they are imported. Estimated cost: A$30 to A$60 for the whole catalogue once, then a few cents per new product. It runs as a background job and can be resumed.

### 2. What a Room Needs

From the room type, its size, the brief and its budget, the AI lists the pieces the room needs and how many (a master bedroom: bed, two bedside tables, two lamps, rug, armchair, dresser, mirror, artwork). It also splits the room budget between them as a guide. The designer can add or remove pieces. This reuses the existing item suggestion.

### 3. Proposing Schemes

For each room:

1. **Directions.** The AI writes three distinct directions grounded in the inspiration and style profile: a name, a two line description, a palette and key materials. They must differ from each other.
2. **Candidates.** For each piece in each direction, the catalogue is searched for products of the right type that are priced, in stock on the supplier's site, not discontinued, sized to fit the room when its size is known, ordered by how closely their look matches the direction.
3. **Picks.** The AI chooses the best product and three alternatives for each piece, with a short reason linked to the inspiration.
4. **Budget.** The existing optimiser (deterministic, tested) chooses among the picks so the scheme stays within the room budget, preferring fit to the direction and then studio margin.
5. **Coherence.** One final AI review of the whole set checks that the pieces work together (no clashing timbers, sensible scale) and can swap a piece for one of its alternatives.
6. **Render.** Each scheme is rendered from its products, each supplier photo sent straight after its product's name, with the instruction to add nothing that is not listed.

All prices and margins are worked out by `lib/pricing`, never by the AI. The AI only chooses among real catalogue products; any product id it returns that is not in the candidate list is rejected.

### 4. Data

- `room_schemes`: room, name, description, palette, materials, status (proposed, chosen, set aside), render, created by, created at.
- `scheme_pieces`: scheme, piece name, quantity, product chosen, locked, reason, sort order.
- `scheme_piece_options`: the shortlisted alternatives for a piece, with fit score and reason.
- `products`: product type, colours, materials, style words, visual description, look vector, date described.

Choosing a scheme copies its pieces into the existing `room_slots` and `slot_options` as selected products, so nothing downstream changes.

### 5. Screens

- **Room schemes page:** the three scheme cards side by side, each with render, name, description, piece photos, total and margin, and **Choose This Scheme**. Propose again, with optional direction in words.
- **Scheme page:** the render; the pieces as a list with photo, name, supplier, size, client price, margin and the AI's reason; alternatives to swap in; lock; re-pick; re-render.
- **Live progress:** while proposing, re-picking or rendering, `room_schemes.progress` holds the current step ("Planning the room", "Choosing the sofa (3 of 9)", "Rendering the room") and is cleared when done. The pages poll a small server action (`schemeProgress`) every 2 seconds, every 6 after a minute, and refresh only when a scheme's status changes.
- **Compare view** (`?view=compare`): schemes as columns, pieces as rows matched by name then product type, with client total, difference from the cheapest, budget, trade cost and margin. Sticky first column when it scrolls sideways.
- **Alternatives** show the price and margin change against the current piece.
- **Render Out of Date:** renders record the variant of every product they show (`RenderReference.variantId`). When the scheme's pieces no longer match, the render is flagged with a Render Again button. Older renders are compared by product name.
- **Earlier Proposals:** previous batches for the room, newest first, each expandable to its cards. Any of them can still be chosen.
- Works on iPad and phone like the rest of the app.
- Clients never see suppliers, trade costs or margin. They see schemes only through presentations, as now.

## Rules That Do Not Change

- AI proposes, the designer decides. Nothing reaches a client until the designer chooses and sends it.
- Every piece is a real, buyable catalogue product. If the catalogue has nothing suitable for a piece, the scheme says so plainly and leaves that piece empty rather than inventing one.
- Renders are labelled indicative.

## Known Gaps

- **Finishes:** there are no paint, flooring or tile suppliers in the catalogue yet. Schemes cover furniture, lighting and decor until finish suppliers are added. Mark to name them.
- **Stock:** "in stock" means the supplier's website shows the product for sale. Real quantities need supplier stock feeds or trade portal access, per supplier. Confirmed stock is still checked through the existing availability request before ordering.
- **Room sizes:** the rooms of the first real project have no measurements, so the fit check is skipped for them until sizes are entered or read from the floor plan.
- **Likeness:** renders copy products closely but not perfectly. A check that compares each piece in a render with its supplier photo and redoes any that drift is the planned follow up.

## Relation to Pull Request 23

Pull request 23 blocked renders until every item had a product. That gate is replaced by this design and will not be merged. Its other changes carry over: photos placed after each product's name, up to twelve product photos, the no extras instruction, swatches and samples left out of search, and supplier names on the render page.

## Cost per Room

About A$1 to A$3 to propose three schemes (several text model calls and three renders). Each re-render of a scheme is about A$0.20 to A$0.40. Figures are estimates and are tracked in AI Gateway.

## Testing

- Unit: candidate filtering (type, stock, size, swatches excluded), rejection of product ids outside the candidates, budget choice through the optimiser, copying a chosen scheme into the schedule, tenant isolation for the new tables.
- Browser, with AI mocked: propose schemes, swap, lock and re-pick, choose a scheme, see it on the schedule; clients cannot open schemes.
- Live, once: the description pass on a sample of 200 products checked by eye, then schemes for a bedroom of the first real project reviewed with Mark.

## Build Order

1. Product description pass and new product fields, run on the catalogue.
2. Room needs and scheme proposal with the data tables.
3. Scheme screens: compare, swap, lock, re-pick, choose.
4. Scheme renders and the follow up likeness check.
