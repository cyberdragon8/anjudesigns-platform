# Suppliers

A supplier is a business the studio buys from. The supplier record holds contact details, the studio's trade discount, optional discount rules by brand or category, an optional trade portal login, and the settings that import the supplier's product range from its website into the [Catalogue](catalogue.md).

## What It Does

- Keeps one record per supplier with contact, ordering email, account number, lead time and freight note.
- Stores a default trade discount, and rules that give a different discount for a brand or a category.
- Stores a trade portal login, encrypted, for suppliers whose trade prices sit behind a sign in.
- Imports the supplier's products from its website, on request or on a schedule, and shows the history of each import.
- Feeds trade cost into every price shown in the platform. See [Pricing Engine](../architecture/pricing-engine.md).

## User Flow

```mermaid
flowchart TD
  A[Add Supplier] --> B[Enter details and default trade discount]
  B --> C{Different discount for a brand or category}
  C -- Yes --> D[Add Trade Discount Rules]
  C -- No --> E[Product Import settings]
  D --> E
  E --> F{Trade prices behind a login}
  F -- Yes --> G[Save Trade Portal Login]
  F -- No --> H[Start Import]
  G --> H
  H --> I[Watch the import log]
  I --> J[Products appear in the Catalogue]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/suppliers` | Suppliers list. Discount, lead time and active can be edited in place | Studio Admin, Designer |
| `/suppliers/new` | Add Supplier | Studio Admin, Designer |
| `/suppliers/[supplierId]` | Supplier page: Details, Trade Discount Rules, Product Import, Trade Portal Login, Earlier Imports | Studio Admin, Designer |
| `/api/cron/scrape-due` | Scheduled route that starts due imports | Vercel Cron with `CRON_SECRET` |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/suppliers/page.tsx`, `new/page.tsx`, `[supplierId]/page.tsx` | The three screens |
| `app/(app)/suppliers/actions.ts` | Server actions: `saveSupplier`, `updateSupplierQuick`, `addRule`, `removeRule`, `saveCredentials`, `removeCredentials`, `saveScrapeConfig`, `startImport` |
| `components/suppliers/` | `supplier-form.tsx`, `supplier-list.tsx`, `rules-manager.tsx`, `import-settings.tsx` |
| `lib/validation/catalogue.ts` | Shared zod schemas: `supplierSchema`, `ruleSchema`, `credentialsSchema`, `scrapeConfigSchema`, plus labels and `nextRunAfter` |
| `lib/catalogue/queries.ts` | `listSuppliers`, `getSupplier`, `listRules`, `getScrapeConfig`, `getCredentialSummary`, `listRuns`, `hasActiveRun`, `closeStalledRuns` |
| `workflows/scrape-supplier.ts` | The import as a durable background job |
| `lib/scraping/` | The import itself. See [Scraping Pipeline](../architecture/scraping-pipeline.md) |
| `lib/crypto/secret-box.ts` | Encrypts and decrypts the saved login |
| `app/api/cron/scrape-due/route.ts` | Starts scheduled imports |

## Data Touched

| Table | How It Is Used |
|---|---|
| `suppliers` | The supplier record, including `default_discount_bps`, `lead_time_days` and `active` |
| `pricing_rules` | One row per brand or category rule. Unique on supplier, match type and match value |
| `supplier_credentials` | One row per supplier. Username and password are stored encrypted |
| `scrape_configs` | One row per supplier: method, start pages, schedule, proxy flag, product limit, next run time |
| `scrape_runs` | One row per import with status, counters and a log |
| `products`, `product_variants`, `price_snapshots` | Written by the import |
| `audit_log` | Every change above is recorded. The login itself is never written to the log |

## Permissions

Every screen and action requires `suppliers.manage`, which Studio Admins and Designers hold. Clients cannot reach any supplier screen. The scheduled route is guarded by the `CRON_SECRET` bearer token and not by a session.

Every query filters on the signed in studio. An id from another studio finds nothing and the action answers "That supplier no longer exists."

## How It Works

### Supplier Details

`saveSupplier` parses the form with `supplierSchema`, converts the discount percentage to basis points (one hundredth of a percent) and inserts or updates the row. The discount must be between 0 and 95 percent. Lead time is 0 to 365 days. `updateSupplierQuick` changes one field at a time from the list screen.

### Discount Rules

`addRule` saves a rule for a brand or a category. Saving a rule that already exists for the same supplier, type and value updates its discount. When the trade cost of a product is worked out, the order is: a saved trade price, then a brand rule, then a category rule, then the supplier's default discount.

### Trade Portal Login

`saveCredentials` encrypts the username and password with `CREDENTIALS_KEY` (AES-256-GCM in `lib/crypto/secret-box.ts`) before storing them. The supplier page only ever shows when a login was saved (`getCredentialSummary`). It never reads the login back to the browser. When the key is not set, saving fails with a plain message.

### Import Settings

`saveScrapeConfig` saves the method, start pages, schedule, proxy flag and product limit.

| Setting | Options |
|---|---|
| Method | Product Feed and Page Data, Read Pages With AI, Signed In Trade Portal |
| Start pages | 1 to 10 full web links. Each is checked to be a public address before it is saved |
| Schedule | Only When I Ask, Every Day, Every Week, Every Month |
| Proxy | On or off. Turning it on is refused unless the proxy account is configured |
| Product limit | 1 to 5,000 |

### Supplier Import

```mermaid
sequenceDiagram
  participant D as Designer
  participant A as startImport action
  participant C as scrape-due cron route
  participant DB as Postgres
  participant W as scrapeSupplierWorkflow
  participant R as lib scraping run
  participant S as Supplier site
  participant U as upsertProducts
  alt Started by hand
    D->>A: Start Import
    A->>DB: Check settings and no active run
    A->>DB: Insert scrape_runs row, trigger manual
    A->>W: start with run id
  else Started on schedule
    C->>DB: Find due configs and move next_run_at
    C->>DB: Insert scrape_runs row, trigger schedule
    C->>W: start with run id
  end
  W->>R: beginRun
  R->>S: Sign in to portal if needed, fetch robots rules
  R-->>W: Plan with first tasks
  loop Each task until the queue is empty or the limit is reached
    W->>R: processTask
    R->>S: Read product feed, sitemap or pages
    R->>U: Save products found
    U->>DB: Upsert products and options, write price_snapshots
    R-->>W: Products seen and new tasks
  end
  W->>R: finishRun
  R->>DB: Mark discontinued, build vectors, copy pictures, describe looks, read sizes
  R->>DB: Set final status and counters
  D->>DB: Page refreshes every 3 seconds and shows the log
```

Key points:

- `startImport` refuses when no start page is saved or when an import for the supplier is already queued or running.
- The import runs as a Vercel Workflow. Each task is its own step, so the job survives a restart.
- The three import methods map to the `scrape_tier` enum values `structured`, `html_ai` and `browser`. See [Scraping Pipeline](../architecture/scraping-pipeline.md) for how each source is read.
- Products are matched on the supplier's own id, so running an import twice changes nothing.
- Each new price and each price change is written to `price_snapshots`.
- At the end of a run the same upkeep that `catalogueUpkeepWorkflow` performs after a manual or CSV add is done inline by `finishRun`: text vectors, picture copies and AI looks, plus reading sizes from product pages.
- While a run is active the supplier page refreshes itself every three seconds (`components/suppliers/import-settings.tsx`).

### Import History

The supplier page lists recent runs (`listRuns`, eight by default) with status, counters and the log.

| Status | Label on Screen |
|---|---|
| `queued` | Waiting to start |
| `running` | Running |
| `succeeded` | Finished |
| `partial` | Finished with gaps |
| `failed` | Failed |

## Edge Cases and Limits

- **One import at a time per supplier.** A second start is refused while one is queued or running.
- **Stalled runs.** A run that has not finished three hours after it started is closed as failed the next time someone starts an import for that supplier.
- **Inactive suppliers** are skipped by the schedule. Their products are also left out of catalogue search and scheme proposals.
- **Discontinued products.** Only a complete, clean run marks products as discontinued. A partial or capped run never does.
- **Trade portal imports** save the price they find as the trade price and leave retail alone.
- **Portals with scripted forms, captchas or text message codes** cannot be signed in to.
- **Losing `CREDENTIALS_KEY`** means saved logins can no longer be decrypted and must be entered again.
- **Robots rules** are honoured. A site that forbids its product feed is read through its sitemap when that is allowed.
- **Deleting a supplier** is not offered as an action. Not confirmed in code that any screen deletes a supplier. A supplier can be made inactive.

## Related

- [Catalogue](catalogue.md)
- [Scraping Pipeline](../architecture/scraping-pipeline.md)
- [Pricing Engine](../architecture/pricing-engine.md)
- [Background Work](../architecture/background-work.md)
- [Ordering](ordering.md)
- [Finishes and Samples](finishes-and-samples.md)
- [Server Actions](../reference/server-actions.md)
- [Data Model](../DATA-MODEL.md)
- [Environment Variables](../ENVIRONMENT.md)
