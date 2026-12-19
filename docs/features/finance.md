# Finance

The Finance page is the studio wide view of money: profit and loss by project, a GST summary to guide the BAS, what clients owe and what the studio owes, and the payments in and out. It is built from the invoices, bills and payments already held, and is a guide, not a ledger. Xero remains the book of record.

## What It Does

- A period switcher: This Month, This Quarter, This Financial Year, Last Financial Year, or a custom range.
- Headline figures for the period: revenue, cost of sales, gross profit and margin, cash received, cash paid out, and what is owed each way as of today.
- **Profit and Loss by Project:** planned and actual figures per project, sortable, with projects earning below their target margin flagged.
- **GST and BAS:** one row per BAS period with the figures a BAS asks for. A BAS (Business Activity Statement) is the form an Australian business lodges to report GST.
- **Owed to You:** unpaid client invoices grouped by how overdue they are (ageing).
- **Bills to Pay:** supplier bills overdue or due in the next 14 days.
- **Payments:** money in and out during the period, with the method.
- **Last Twelve Months:** a monthly trend of revenue, cost of sales and gross profit.
- A GST summary download as a spreadsheet file for the accountant.

## User Flow

```mermaid
flowchart TD
  A[Open Finance] --> B[Choose a period]
  B --> C[Read headline figures]
  C --> D[Review profit and loss by project]
  C --> E[Review GST and BAS rows]
  C --> F[Check who owes what]
  E --> G[Download GST summary]
  D --> H[Open a project Money tab]
  F --> H
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/finance` | The Finance page. Query parameters `period`, `from`, `to`, `sort`, `dir` | Studio with `projects.view_costs` |
| `/api/finance/gst?from=&to=` | GST summary as a CSV download | Studio with `projects.view_costs` |
| `/settings/accounting` | GST and Invoice Defaults form, and the setup checklist | Studio admin with `studio.manage_accounting` |
| `/projects/[projectId]/money` | Project P&L panel on the Money tab | Studio with cost access |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/finance/page.tsx` | The page |
| `lib/finance/figures.ts` | Every sum: GST split, ageing, payments, period summary, project P&L, BAS, trend, CSV helpers. Pure and unit tested in `tests/finance.test.ts` |
| `lib/finance/periods.ts` | Date ranges: financial years, BAS quarters and months, period resolution |
| `lib/finance/queries.ts` | `getFinanceSettings`, `loadStudioFinance`, `projectPlan` |
| `lib/finance/settings.ts` | Finance settings with defaults |
| `app/api/finance/gst/route.ts` | CSV export |
| `app/(app)/settings/accounting/actions.ts` | `saveFinanceSettings` |
| `components/finance/` | Period switcher and trend chart |

## Data Touched

| Table | How It Is Used |
|---|---|
| `invoices`, `bills` | Totals, amounts paid, dates and status. Read only |
| `payments` | Payments Xero recorded |
| `card_payments` | Card payments taken here |
| `projects`, `clients`, `suppliers` | Names, stage, budget and target margin |
| Selections tables | Each project's planned sell and margin, through `loadSchedule` |
| `studio_finance_settings` | GST registration, BAS period, payment terms, deposit percentage, financial year start month. Written by the settings form |

## Permissions

- The page and the CSV export need `projects.view_costs`. The Finance menu item only shows with that permission. In the current role table that is studio admins and designers.
- Saving finance settings needs `studio.manage_accounting`, which only studio admins hold. Links to change settings are shown only to them.
- Clients can never reach it. The export answers 404 to anyone without the permission.

## How It Works

### Which Documents Count

Drafts exist only in Studio Anju and voided documents never count. Everything on the page uses "live" documents: status is not `draft` and not `voided`.

### GST

Invoices and bills are stored including GST. For a GST registered studio the GST in a document is taken as one eleventh of its total, rounded to the cent. A studio that is not registered has no GST in its figures. This is a guide: Xero holds the real tax rate on each line, and a GST free line would make the figure here too high. The page and the export both say to confirm with an accountant or Xero before lodging.

### Period Summary

| Figure | Basis |
|---|---|
| Revenue, cost of sales, gross profit | Invoices and bills by their issue date, before GST. This is the accruals basis |
| Cash received, cash paid out | Payments by the day they were made |
| Owed to You, You Owe | As of today, whatever period is chosen |

### Project Profit and Loss

Each project row combines a plan and actuals. The plan comes from the project's selections: planned sell and planned margin before GST, plus the budget. Actuals are invoiced and billed to date. Gross profit is invoiced less billed, both before GST, so it compares like for like with the project's target margin. A project with revenue and a margin below its target is flagged. The table lists projects that are not complete, plus any with an invoice or bill in the period. Projects with no margin yet sort to the end.

### BAS Rows

`basSummary` produces a row for each BAS period that overlaps the range, quarterly or monthly according to the studio's setting.

| Column | Meaning |
|---|---|
| G1 | Total sales including GST |
| 1A | GST on sales |
| Purchases | Supplier bills including GST |
| 1B | GST on purchases |
| Net GST | 1A less 1B. Positive is GST to pay, negative is a refund |

Only the part of each BAS period inside the chosen range is counted, so a custom range gives a part period.

### Ageing

Unpaid live invoices are grouped by days past the due date: Current, 1 to 30, 31 to 60, 61 to 90, and over 90.

### Payments

`combinePayments` merges payments Xero recorded with card payments taken here. A card payment is also recorded in Xero, and Xero reports it back as an ordinary payment, so that copy is left out to avoid counting it twice. Methods shown are Card, Xero, and Bank for bills paid through a Xero batch payment.

### Finance Settings

| Setting | Default | Range |
|---|---|---|
| GST registered | Yes | Yes or no |
| BAS period | Quarterly | Quarterly or monthly |
| Payment terms | 14 days | 0 to 120 days |
| Suggested deposit | 50 percent | Above 0 up to 100 percent |
| Financial year start month | July | 1 to 12 |

Until a studio saves its own, the defaults apply. Payment terms and the deposit percentage prefill the new invoice form.

### The CSV Export

The file has a guide line, the BAS rows with a total, then every live client invoice and supplier bill in the range with its GST split. Cells are quoted, and a leading formula character is neutralised so a spreadsheet does not run it. The response is `private, no-store`.

## Edge Cases and Limits

- All dates are plain `YYYY-MM-DD` text and "today" is taken in Brisbane time.
- An invalid or missing period falls back to this financial year. The export answers 400 for an invalid range.
- A very long custom range is capped at 120 BAS periods.
- Figures depend on what has been read back from Xero. A payment made in Xero shows after the webhook, the daily check, or a refresh.
- The page loads every invoice, bill and payment for the studio on each request. There is no paging in `loadStudioFinance`.
- This page does not replace Xero reports. It does not handle GST free lines, credit notes or expenses outside project bills.

## Related

- [Invoices and Bills](invoices-and-bills.md)
- [Card Payments](card-payments.md)
- [Xero Sync](../architecture/xero-sync.md)
- [Pricing Engine](../architecture/pricing-engine.md)
- [Selections and Budget](selections-and-budget.md)
- [Glossary](../reference/glossary.md)
- [Data Model](../DATA-MODEL.md)
