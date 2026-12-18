# Search

The platform has four kinds of search. All of them run inside the app against Postgres. There is no separate search service or index to keep in step.

| Search | Where | What It Finds | Technique |
|---|---|---|---|
| Command palette | Any studio page | Projects, rooms, clients, suppliers, help, products | Case insensitive text match, plus smart product search |
| Smart product search | Catalogue page, command palette, Ask AI | Catalogue products | Query parsing, text match and vector similarity, blended |
| Suggestions | Catalogue search box and filter fields | Types, suppliers, brands, colours, materials, products | Ranked prefix and word matching |
| Help search | Help centre, command palette, Ask AI | Help articles | In memory match on title, summary and keywords |

Related uses of the same vectors, covered elsewhere: matching products to a room's style in [Selections and Budget](../features/selections-and-budget.md) (`lib/selection/queries.ts`) and choosing candidates for [Room Schemes](../features/room-schemes.md) (`lib/schemes/candidates.ts`).

## Command Palette Search

`paletteSearch` in `app/(app)/palette-actions.ts` is a server action. It requires `projects.manage`, trims the text to 100 characters, needs at least two, and runs its queries in parallel. Every query filters on `studio_id`. Wildcard characters in the typed text are escaped before being used in `ILIKE`.

| Group | Columns Matched | Order | Limit |
|---|---|---|---|
| Projects | `projects.name`, `clients.name`, `projects.site_address` | Most recently updated | 5 |
| Rooms | `rooms.name`, `projects.name` | Project recency, then room order | 5 |
| Clients | `clients.name`, `clients.email` | Name | 4 |
| Suppliers | `suppliers.name` | Name | 4 |
| Products | Smart product search | Best match | 6 |
| Help | Title, summary, keywords, every word must appear | Registry order | 4 |

Suppliers and products are returned only with `suppliers.manage`. The browser waits 200 milliseconds after typing stops and discards answers to older searches.

## Smart Product Search

`smartSearch` in `lib/catalogue/search.ts` reads a plain search such as "oat boucle armchair under 2k" and turns it into filters and a ranking.

```mermaid
flowchart TD
  A[Typed search] --> B[parseSearchQuery]
  B --> C[Price limits]
  B --> D[Sizes and shape]
  B --> E[Product types]
  B --> F[Remaining words]
  F --> G{AI available}
  G -->|Yes| H[Embed the words, cached 10 minutes]
  G -->|No| I[Words only]
  C --> J[Base filter]
  D --> J
  E --> J
  J --> K[Text candidates, up to 500]
  H --> L[Look candidates by cosine distance, up to 120]
  J --> L
  I --> K
  K --> M[Merge and rank]
  L --> M
  M --> N[Sort, page and load product cards]
```

### Parsing

`parseSearchQuery` in `lib/catalogue/search-query.ts` is a pure function with unit tests. It pulls out:

| Part | Examples | Becomes |
|---|---|---|
| Price | "under 2k", "between 300 and 600", "$450.50" | Minimum and maximum in cents |
| Size | "120cm", "1.2m", "120 wide", "depth 90", "wider than 2m" | Width, depth and height ranges in millimetres |
| Shape | Words that name a shape, such as round | A shape filter |
| Product type | "dining chairs", "armchair" | One or more type keys from `lib/catalogue/product-types.ts` |
| Words | Whatever is left, up to 8 | Text match terms and the phrase to embed |

A size with no unit is read as centimetres, or millimetres above 500. A single size matches 5 percent either side, because listed sizes are rounded. Limits typed in the words combine with the filter fields on the page, and the narrower range wins. A type or shape chosen in a filter wins over one named in the words.

### Base Filter

Candidates must belong to the studio, come from an active supplier, have at least one option with a retail price, and pass the page's filters. When a type was named, products of that described type match, and so do products not yet described whose name or category contains the type's name.

### Two Candidate Sets

| Set | How | Limit |
|---|---|---|
| Text | Every word appears in the name, brand, look description, colour, materials or category, or the whole search appears in an option's SKU | 500 |
| Look | Nearest `products.look_embedding` to the search vector by cosine distance, using pgvector | 120 |

The search vector comes from `embedText` with the `embedding` model (1,536 numbers). Vectors for recent searches are kept in memory for 10 minutes, up to 200 entries, so paging and typing do not embed the same words again. This cache is per server instance. If embedding fails, or AI is mocked, search carries on with words alone.

`look_embedding` is made during catalogue upkeep from an AI description of the product photo. A product without one can still be found by text. See [Scraping Pipeline](scraping-pipeline.md) and [AI Architecture](ai.md).

### Ranking

`rankResults` scores each merged candidate:

- Text score from 0 to 1. Each word takes the best field it appears in: name 1, brand 0.7, colour and materials 0.6, category 0.5, look description 0.4. The whole phrase in the name adds 0.25. A SKU match scores 1.
- Look similarity is 1 minus the cosine distance. It counts only when the distance is 0.75 or less.
- The blend is 0.6 look plus 0.4 text. With no vector it is the text score alone.
- A product whose described type matches the search gets a boost of 1, so real beds come before bedside tables for "bed".
- A product with no text match and no close look is dropped.

Results can then be re-sorted by price or age. Best Match keeps the ranking. The ranked ids are paged in memory and only the page's product cards are loaded.

### More Like This

`moreLikeThis` returns the eight current products nearest to one product's `look_embedding`. It is used on the product page.

## Suggestions

`catalogueSuggestions` in `app/(app)/catalogue/search-actions.ts` requires `suppliers.manage`, needs at least two characters and reads at most 60. `buildCatalogueSuggestions` in `lib/catalogue/suggestions.ts` groups what it finds:

| Group | Limit | Choosing It |
|---|---|---|
| Product Types | 4 | Filters by type |
| Suppliers | 3 | Filters by supplier |
| Brands | 3 | Filters by brand. A brand that is also a supplier's name is listed once, as the supplier |
| Colours | 4 | Filters by colour |
| Materials | 4 | Filters by material |
| Products | 5 | Opens the product |

Colours and materials are stored as free text such as "Oak, steel", so each part is split out and counted on its own.

`lib/search/suggest.ts` holds the shared, pure ranking used by every suggestion box. `matchScore` gives 4 for an exact match, 3 for a match at the start, 2 when every word starts a word, and 1 to 2 for a match inside a word. Every typed word must appear. `highlightParts` marks the matching parts for bold display.

## Help Search

Help articles are MDX files in `content/help/`, indexed in `content/help/registry.ts` with a title, summary, keywords and the roles that may see them. There are three matchers over that index:

| Where | Function | Rule |
|---|---|---|
| Help centre page | `app/(app)/help/help-search.tsx` | Filters in the browser. Every typed word must appear |
| Command palette | `paletteSearch` | Every typed word must appear in the title, summary or keywords |
| Ask AI `searchHelp` tool | `matchHelp` in `lib/ask/shape.ts` | Scored: keyword match 3 or 2, title 2, summary 1. Stop words are ignored and plurals match singulars |

All three start from `articlesFor(role)`, so a client only ever finds articles written for clients.

## Tenancy and Permissions

- Every database search filters on the signed in studio.
- The palette and its search need `projects.manage`. Product and supplier results need `suppliers.manage`.
- Search results show retail and client prices. Trade cost appears only in the catalogue quick view, and only with `projects.view_costs`.

## Limits and Known Trade Offs

- Text matching uses `ILIKE` with a leading wildcard, which cannot use an ordinary index. Candidate limits keep it bounded. No vector index (HNSW or IVFFlat) is created on `look_embedding` in `lib/db/migrations/`, so the look search is an exact scan over the filtered products.
- Ranking happens in application memory over at most 620 candidates per search.
- There is no typo tolerance in text matching. The look vector gives some tolerance for meaning.
- Search text sent for embedding goes to an AI provider through the Vercel AI Gateway.

## Related

- [Ask AI and Search](../features/ask-ai-and-search.md)
- [Catalogue](../features/catalogue.md)
- [Help Centre](../features/help-centre.md)
- [AI Architecture](ai.md)
- [Multi-Tenancy](multi-tenancy.md)
- [Authorisation](authorisation.md)
- [Data Model](../DATA-MODEL.md)
