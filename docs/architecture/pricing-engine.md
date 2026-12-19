# Pricing Engine

The pricing engine is the set of pure functions that turn supplier prices into what the studio pays, what the client pays, and what the studio earns. It lives in `lib/pricing/` and `lib/selection/figures.ts`. No AI model ever calculates a price. Every figure on a screen, a PDF, an invoice or an optimiser result comes from these functions.

## Ground Rules

| Rule | Detail | Where |
|---|---|---|
| Money is whole cents | Every amount is an integer number of cents. Floating point dollars are never used for sums | `lib/pricing/money.ts` |
| Percentages are basis points | A basis point (bps) is one hundredth of a percent. 4000 bps is 40%. Discounts, markups and margins are stored this way | `lib/db/schema/catalogue.ts`, `lib/db/schema/projects.ts` |
| Supplier prices include GST | Retail and trade prices on a product option are stored including GST (Goods and Services Tax, 10% in Australia) | `product_variants.retail_cents`, `product_variants.trade_cents` |
| Margin is reported before GST | Margin is client price less trade cost with GST taken out of both, so it matches the project's target margin | `optionFigures` in `lib/selection/figures.ts` |
| Upper limit | `MAX_CENTS` is 2,000,000,000 cents, which is $20 million. It keeps values inside a 32 bit integer column | `lib/pricing/money.ts` |
| Pure functions | No database or network access. Covered by unit tests in `tests/` | `lib/pricing/*`, `lib/selection/figures.ts` |

## Module Map

| File | What It Holds |
|---|---|
| `lib/pricing/money.ts` | `parseMoney`, `formatMoney`, `moneyInputValue`, `dollarsToCents`, `splitGst`, `formatPercent`, `GST_RATE_BPS`, `MAX_CENTS` |
| `lib/pricing/trade.ts` | `tradeCost` (what the studio pays), `marginAtRetail`, `basisLabels` |
| `lib/pricing/budget.ts` | `summariseBudget` (project budget, room allocations, target margin, maximum trade spend) |
| `lib/pricing/optimise.ts` | `optimise` (the best margin within budget solver) |
| `lib/selection/figures.ts` | `sellPrice`, `optionFigures`, `againstBudget`, `addToTotals`, `marginBps`, `sellPolicyText` |
| `lib/selection/lead-time.ts` | `arrivalCheck`, `lateSelections`, `todayInBrisbane`, `addDays` |

## Money and GST

`parseMoney` accepts text such as `45000`, `45,000` or `$45,000.50` and returns cents, or `null` when the text is not a valid amount or is over the upper limit. `formatMoney` prints whole dollars without cents and other amounts with two decimal places. A missing amount prints as "Not set".

`splitGst(cents, gstInclusive)` returns the three views of one amount.

| Input | Ex GST | GST | Inc GST |
|---|---|---|---|
| Amount includes GST | `round(cents x 10000 / 11000)` | `cents - exGst` | `cents` |
| Amount excludes GST | `cents` | `round(cents x 1000 / 10000)` | `cents + gst` |

A project budget carries a `gst_inclusive` flag. `againstBudget(sellCents, budgetIncludesGst)` converts a client price to the same basis as the budget before the two are compared, so a budget entered before GST is compared with prices before GST.

## Trade Cost

Trade cost is what the studio pays the supplier for one item. `tradeCost` in `lib/pricing/trade.ts` resolves it in a fixed order and reports which rule applied (the `basis`).

```mermaid
flowchart TD
  A[Product option] --> B{Trade price saved}
  B -- Yes --> C["Cost is the trade price. Basis trade_price"]
  B -- No --> D{Retail price known}
  D -- No --> E["No cost. Basis none"]
  D -- Yes --> F{Brand rule matches}
  F -- Yes --> G["Retail less brand discount. Basis brand_rule"]
  F -- No --> H{Category rule matches}
  H -- Yes --> I["Retail less category discount. Basis category_rule"]
  H -- No --> J{Supplier default discount above zero}
  J -- Yes --> K["Retail less supplier discount. Basis supplier_discount"]
  J -- No --> L["Cost equals retail. Basis retail"]
```

Details that matter:

- A saved trade price always wins. The discount shown beside it is worked back from retail: `round((retail - trade) x 10000 / retail)`, never below zero.
- Rules belong to one supplier (`pricing_rules`). Brand and category are compared without regard to case or surrounding spaces.
- A brand rule beats a category rule when both match.
- The discounted cost is `round(retail x (10000 - discountBps) / 10000)`.
- `marginAtRetail` gives the margin when an item is sold at its retail price. It is used on catalogue screens. It compares the two amounts as stored, both including GST.

## Client Price

The client price (sell price) is what the client pays for one item, including GST. `sellPrice` in `lib/selection/figures.ts` works it out.

```mermaid
flowchart TD
  A[Item on the schedule] --> B{Exact client price typed on the item}
  B -- Yes --> C[Use the typed price]
  B -- No --> D{Project sell policy}
  D -- retail --> E[Retail price]
  D -- markup --> F["Trade cost plus the markup percentage"]
  D -- discount --> G["Retail less the discount percentage"]
```

| Policy | Stored As | Formula | Result When Data Is Missing |
|---|---|---|---|
| Retail | `projects.sell_policy = "retail"` | `retailCents` | `null` when there is no retail price |
| Markup | `"markup"` with `sell_adjust_bps` | `round(costCents x (10000 + adjustBps) / 10000)` | `null` when there is no trade cost |
| Discount | `"discount"` with `sell_adjust_bps` | `round(retailCents x (10000 - adjustBps) / 10000)` | `null` when there is no retail price |
| Item override | `room_slots.sell_override_cents` | The typed amount | Always wins when set |

The sell policy and target margin are saved with the project. `saveProject` in `app/(app)/projects/actions.ts` only writes them for someone holding the `studio.manage_pricing_policy` permission. The item override is only written for someone holding `projects.view_costs` (`saveSlot` in `app/(app)/projects/selection-actions.ts`).

## Margin and Totals

`optionFigures` combines the steps above for one product option and returns `sellCents`, `costCents`, `marginExGstCents` and the cost `basis`.

- `marginExGstCents = exGst(sellCents) - exGst(costCents)`. It is `null` when either price is missing.
- `addToTotals` adds an option to running totals, multiplied by quantity. Options with a missing figure are skipped, so totals only count priced items.
- `marginBps(totals)` is margin before GST divided by client price before GST, in basis points.

## Budget Summary

`summariseBudget` in `lib/pricing/budget.ts` describes a project budget.

| Field | Meaning |
|---|---|
| `incGst`, `exGst`, `gst` | The budget in all three views, from `splitGst` |
| `allocated` | Sum of room budgets. Room budgets are entered on the same basis as the project budget |
| `unallocated`, `overAllocated` | Project budget less room budgets. Over allocation is allowed and flagged |
| `targetMargin` | `round(exGst x targetMarginBps / 10000)` |
| `maxTradeSpend` | `exGst - targetMargin`, the most the studio can spend with suppliers before GST and still hit its target |

## Worked Example

All numbers are invented. The arithmetic follows the code exactly.

A sofa has a retail price of $2,200.00 including GST (220,000 cents). The supplier, Example Furniture Co, has a default trade discount of 40% (4000 bps). No rule matches and no trade price is saved.

| Step | Calculation | Result |
|---|---|---|
| Trade cost | `round(220000 x 6000 / 10000)` | 132,000 cents, $1,320.00, basis `supplier_discount` |
| Client price, retail policy | `retailCents` | 220,000 cents, $2,200.00 |
| Client price ex GST | `round(220000 x 10000 / 11000)` | 200,000 cents |
| Trade cost ex GST | `round(132000 x 10000 / 11000)` | 120,000 cents |
| Margin before GST | `200000 - 120000` | 80,000 cents, $800.00 |
| Margin percentage | `round(80000 x 10000 / 200000)` | 4000 bps, 40% |

The same sofa under other settings:

| Setting | Calculation | Client Price | Margin Before GST |
|---|---|---|---|
| Markup policy at 50% | `round(132000 x 15000 / 10000)` | 198,000 cents, $1,980.00 | `180000 - 120000` = 60,000 cents, $600.00 |
| Discount policy at 5% | `round(220000 x 9500 / 10000)` | 209,000 cents, $2,090.00 | `190000 - 120000` = 70,000 cents, $700.00 |
| Brand rule at 45% | Cost `round(220000 x 5500 / 10000)` = 121,000 cents | 220,000 cents under retail policy | `200000 - 110000` = 90,000 cents, $900.00 |
| Trade price of $1,150.00 saved | Cost 115,000 cents. Shown discount `round(105000 x 10000 / 220000)` = 4773 bps | 220,000 cents under retail policy | `200000 - 104545` = 95,455 cents, $954.55 |

A project budget of $50,000 including GST with a 25% target margin:

| Field | Calculation | Result |
|---|---|---|
| `exGst` | `round(5000000 x 10000 / 11000)` | 4,545,455 cents |
| `gst` | `5000000 - 4545455` | 454,545 cents |
| `targetMargin` | `round(4545455 x 2500 / 10000)` | 1,136,364 cents |
| `maxTradeSpend` | `4545455 - 1136364` | 3,409,091 cents |

## Best Margin Within Budget

`optimise(rooms, projectBudgetCents, minFit)` in `lib/pricing/optimise.ts` picks one product option per item so the studio earns the most margin without going over any room budget or the project budget. It is deterministic. The same input always gives the same answer.

### Inputs

| Type | Fields |
|---|---|
| `OptRoom` | `id`, `budgetCents` (or `null`), `slots` |
| `OptSlot` | `id`, `quantity`, `lockedOptionId` (or `null`), `options` |
| `OptOption` | `id`, `sellCents` (already on the budget's GST basis), `marginCents` (before GST), `fit` (style fit score, 0 to 100) |

### Method

The problem is a multiple choice knapsack: each item takes at most one option, and total spend is capped. It is solved exactly by dynamic programming on a grid of spend levels.

```mermaid
flowchart TD
  A[Work out the ceiling] --> B["Grid unit is ceiling divided by 20000, rounded up"]
  B --> C["Per room: best value at every spend level up to the room budget"]
  C --> D["Across rooms: best value at every spend level up to the project budget"]
  D --> E{Any plan reaches the cap}
  E -- No --> F[Result is not feasible]
  E -- Yes --> G[Walk back through the tables to recover the choices]
  G --> H["Return choices, unfilled items, spend and margin"]
```

1. **Ceiling.** The project budget when there is one. Otherwise the sum of room budgets plus the cost of every option, which is high enough to never bind.
2. **Grid.** Spend is tracked in 20,000 steps. The step size is `max(1, ceil(ceiling / 20000))` cents. A $100,000 budget is tracked in $5 steps. A $50,000 budget is tracked in $2.50 steps.
3. **Rounding.** Each option's cost (`sellCents x quantity`) is rounded up to the grid. A plan can come in slightly under what was possible, but never over budget.
4. **Room pass.** For each room the solver builds a curve: the best value reachable at each spend level, capped at the room budget when the room has one.
5. **Project pass.** Room curves are combined under the project cap.
6. **Walk back.** The stored picks are read backwards to list the chosen option per item and the items left unfilled.

### What Counts as Best

| Priority | Rule | How |
|---|---|---|
| 1 | Fill as many items as possible | Each filled item adds a bonus (`FILL_BONUS`, 1e15) larger than any realistic margin |
| 2 | Earn the most margin | Value is `marginCents x quantity x 1000` |
| 3 | Prefer the better style fit on a tie | The fit score is added to the value. It is always smaller than one cent of margin |

### Rules and Limits

- **Locked items are never changed.** A locked item has exactly one candidate and must be bought.
- **Minimum fit.** Options below `minFit` are dropped, unless the option is locked. The Selections screen offers 0, 50, 60, 70 and 80 (`minFitSchema` in `lib/validation/selection.ts`).
- **Empty items are allowed.** An unlocked item may be left unfilled when nothing fits. It is listed in `unfilled`.
- **Not feasible.** When locked items alone cost more than a budget, `feasible` is `false` and no choices are returned.
- **Grid precision.** Because costs round up to the grid, the answer is exact on the grid and may leave a few dollars unspent on very large budgets.
- **Only buyable options go in.** The caller (`runOptimiser` in `app/(app)/projects/selection-actions.ts`) leaves out options with no price, options that are out of stock and discontinued products. A locked choice is always kept.
- **Scope.** The solver looks at margin and fit only. It does not consider lead time, supplier spread or freight.

Room schemes reuse the same solver. `chooseWithinBudget` in `lib/schemes/rules.ts` keeps the AI's first picks when they fit the room budget, and calls `optimise` with one room when they do not.

## Lead Time

`lib/selection/lead-time.ts` answers one question: if an item were ordered today, would it arrive before the project's target date?

- Dates are plain `YYYY-MM-DD` calendar dates. "Today" is today in Brisbane (`todayInBrisbane`).
- `arrivalCheck` adds the supplier's lead time in days (`suppliers.lead_time_days`) to today and compares the result with `projects.target_date`.
- It returns `null` when the lead time or the target date is unknown, so nothing is flagged on missing data.
- `lateSelections` counts the items in a room whose selected product would arrive late.

## Where the Engine Is Used

| Caller | Use |
|---|---|
| `lib/selection/queries.ts` (`loadSchedule`) | Live figures for every option on a project's schedule |
| `app/(app)/projects/selection-actions.ts` | Optimiser preview and apply |
| `lib/schemes/candidates.ts`, `lib/schemes/rules.ts` | Prices for scheme candidates, and keeping a scheme within the room budget |
| `app/(app)/catalogue/` pages and `search-actions.ts` | Trade cost and margin at retail on catalogue screens, for people allowed to see costs |
| `lib/schedules/build.ts` | Schedule PDF copies. Costs are removed for client and trade copies before anything is drawn |

## Related

- [Selections and Budget](../features/selections-and-budget.md)
- [Room Schemes](../features/room-schemes.md)
- [Suppliers](../features/suppliers.md)
- [Catalogue](../features/catalogue.md)
- [Data Model](../DATA-MODEL.md)
- [Glossary](../reference/glossary.md)
