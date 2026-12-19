# Background Work

Work that is too slow for a page request, and work that runs on a schedule. There are two mechanisms: Vercel Workflow jobs and Vercel Cron routes.

## Overview

```mermaid
flowchart LR
  subgraph Triggers
    ACT["Server action"]
    CRON["Vercel Cron"]
  end
  ACT --> START["lib/jobs/start.ts<br/>launch"]
  START -- "queued" --> WF["Vercel Workflow<br/>durable job"]
  START -- "queue unreachable" --> AFTER["Run after the response<br/>with next/server after"]
  CRON --> ROUTE["Cron route<br/>checks CRON_SECRET"]
  ROUTE -- "supplier imports" --> WF
  ROUTE -- "other jobs" --> INLINE["Does the work in the request"]
  WF --> STEPS["Steps<br/>each retried on failure"]
  STEPS --> DB[("Status columns in Postgres")]
  UI["Screen"] -- "polls" --> DB
```

## Workflow Jobs

A workflow is a function marked `"use workflow"` that calls step functions marked `"use step"`. The workflow function only orchestrates. Each step does one piece of work, is retried if it fails, and its result is remembered, so a job carries on after a restart without starting again.

Workflows are enabled by `withWorkflow` in `next.config.ts`. Their endpoints live under `/.well-known/workflow/`, which `proxy.ts` leaves alone.

### Starting a Job

`lib/jobs/start.ts` exports `jobs`, one starter per job. Each calls `launch`, which:

1. Tries `start(workflow, args)` from `workflow/api`.
2. If the job system cannot be reached, logs it and runs the same function straight after the response using `after` from `next/server`.

A job is therefore never silently dropped. Every argument is plain data: ids and small arrays, never objects with methods.

### Every Job

| Job | Workflow | Started By | Steps | Purpose |
|---|---|---|---|---|
| Read a document | `readDocumentWorkflow` in `workflows/jobs.ts` | `jobs.readDocument`, after a document upload, pasted text or a retry | One: `runExtraction` | Reads a proposal or specification with AI into a draft brief, rooms and budget |
| Read a floor plan | `readPlanWorkflow` | `jobs.readPlan`, after a plan upload or a retry | One: `runPlanExtraction` | Redraws an uploaded plan with AI into editable geometry |
| Make a render | `renderWorkflow` | `jobs.render`, from creating a render, a new version, a single item change, or rendering a scheme again | One: `generateRender` | Generates a room render and stores the image |
| Analyse inspiration images | `analyseImagesWorkflow` | `jobs.analyseImages`, after images are added to a project, including a site visit photo sent to Inspiration | Lists up to 60 pending images, then one step per image, four at a time | Describes each image and stores a style vector |
| Catalogue upkeep | `catalogueUpkeepWorkflow` | `jobs.catalogueUpkeep`, after imports and manual or CSV adds | Three loops: embed in batches of 100, copy images in batches of 40, describe looks in batches of 40 | Builds matching vectors, copies product pictures into the private store, and has AI describe each product from its photo |
| Propose room schemes | `proposeSchemesWorkflow` | `jobs.proposeSchemes`, from Propose Schemes on a room | Plan the batch once, then build each scheme in parallel, then render each in parallel | Produces three schemes for a room from real catalogue products |
| Re-pick a scheme | `repickSchemeWorkflow` | `jobs.repickScheme`, from Re-pick on a scheme | Build the scheme again with the designer's steer, then render it | Replaces the unlocked pieces of one scheme |
| Process a site visit | `siteVisitWorkflow` | `jobs.processSiteVisit`, when a visit is finished | Lists voice notes without a transcript, transcribes four at a time, then drafts | Transcribes voice notes and drafts brief additions and rooms for review |
| Import a supplier | `scrapeSupplierWorkflow` in `workflows/scrape-supplier.ts` | `startImport` on the supplier screen, or the `scrape-due` cron route | Begin, then one step per page from a task queue, then finish | Imports a supplier's range from its website |

Loop limits in `catalogueUpkeepWorkflow` cap one run at 20 embedding batches, 60 image batches and 60 description batches.

### The Supplier Import Job

This job is different from the others because it is long and walks many pages.

| Behaviour | Detail |
|---|---|
| Queue | Starts from the plan's tasks. Each page can add new tasks |
| Limits | Stops when the supplier's `max_products` is reached or after 400 steps. The run is then marked as capped |
| Pause | Sleeps one second between pages to keep load on the supplier's site low |
| Failures | A failed page is noted on the run and the job carries on. A `PermanentScrapeError` becomes a `FatalError`, so that step is not retried |
| Finish | Records the outcome on `scrape_runs`. Only a complete, clean run may mark products as no longer listed |

See [Scraping Pipeline](scraping-pipeline.md).

### Status and Polling

Each record a job works on has a status the screen can poll.

| Record | Status Values | Column |
|---|---|---|
| Document | `extracting`, `draft`, `accepted`, `failed`, `stored` | `documents.status` |
| Floor plan | `extracting`, `draft`, `ready`, `failed` | `floor_plans.status` |
| Render | `generating`, `ready`, `failed` | `renders.status` |
| Inspiration image | `pending`, `analysed`, `failed` | `inspiration_items.status` |
| Room scheme | `proposing`, `ready`, `failed`, `chosen`, `set_aside` | `room_schemes.status`, with live text in `progress` |
| Site visit | `capturing`, `processing`, `ready`, `applied`, `failed` | `site_visits.status` |
| Supplier import | `queued`, `running`, `succeeded`, `partial`, `failed` | `scrape_runs.status` |

Failed records keep an `error` message and offer a retry on screen.

### Local Development

Workflow's local mode uses Node's built in SQLite, which needs Node 22.13 or later. The project pins Node 24 in `.nvmrc`.

## Cron Routes

Schedules are set in `vercel.ts`. Vercel Cron runs in UTC. The studio is in Brisbane, which is UTC plus 10 hours all year.

| Route | Schedule in UTC | Brisbane Time | Purpose |
|---|---|---|---|
| `/api/cron/scrape-due` | `15 * * * *` | Every hour at quarter past | Starts a supplier import for each active supplier whose schedule is not `off` and whose `next_run_at` has passed. Up to 20 per run. Skips a supplier that already has a queued or running import |
| `/api/cron/pinterest-sync` | `0 17 * * *` | 3 am daily | Re-reads up to 40 linked Pinterest boards, least recently synced first, then analyses up to 25 new images per touched project |
| `/api/cron/xero-sync` | `0 19 * * *` | 5 am daily | For every studio with a connected Xero, checks invoices and bills still open in Xero, in case a webhook was missed |
| `/api/cron/presentation-reminders` | `0 23 * * *` | 9 am daily | Sends one reminder for each presentation published three or more days ago with no decisions and no reminder sent. Up to 50 per run. Also does the daily housekeeping below |
| `/api/cron/signing-reminders` | `30 23 * * *` | 9:30 am daily | Sends one reminder for each proposal still waiting to be signed, when its link runs out within the number of days the studio chose in Proposal Settings and it was sent at least a day ago. The reminder is the optional `signing_reminder` email, sent to one person with an unsubscribe link. The person's choices are checked first, so someone who gets no reminder keeps the link they have. Otherwise the reminder carries a fresh link and the earlier one stops working. Up to 200 per run |
| `/api/cron/payment-reminders` | `5 23 * * *` | 9:05 am daily | For every studio with payment reminders switched on, sends the reminders due today. Each is claimed under a key that can exist only once, so nothing goes twice. A reminder is an optional email to one person. The studio's copy addresses each get their own separate send. A client who has unsubscribed is not sent one: the step is recorded as Not Sent, Unsubscribed and is not tried again |

Housekeeping done by `presentation-reminders`:

- Deletes rate limit counters older than a day.
- Deletes sign in records older than twelve months.

### How a Cron Route Is Guarded

Every cron route starts with the same check: the `Authorization` header must equal `Bearer` plus `CRON_SECRET`. Without the variable set, every call answers 401 and does nothing. Vercel sends the header automatically when `CRON_SECRET` is set on the project.

Cron jobs run only on the production deployment. They do not run on previews or locally. To run one locally, call the route yourself with the header.

## Adding a Background Job

1. Write the work as a plain function in `lib/`. It should record its own outcome on the record it works on.
2. Add a workflow to `workflows/jobs.ts`: a `"use workflow"` function that calls `"use step"` functions.
3. Add a starter to `jobs` in `lib/jobs/start.ts`.
4. Pass ids, not objects.
5. Give the record a status column, show it on screen, and offer a retry when it fails.

## Related

- [AI](ai.md)
- [Scraping Pipeline](scraping-pipeline.md)
- [Webhooks and Cron](../reference/webhooks-and-cron.md)
- [Monitoring](../operations/monitoring.md)
