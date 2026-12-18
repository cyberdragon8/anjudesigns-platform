# Monitoring and Logs

Where to look when you want to know whether the platform is healthy, and how to find out what went wrong.

There is no separate monitoring service in the code. Everything goes to Vercel's runtime logs, Vercel Analytics, Speed Insights, and a few tables in the database that record what happened.

## Where To Look

| Question | Look At |
|---|---|
| Did a request fail | Vercel runtime logs, search for `request_error` |
| What did a person see when it failed | The reference on their error screen. Search the logs for it |
| Did a scheduled job run | Cron Jobs in the Vercel project, and the logs for its path |
| Did a background job run | Workflow runs in the Vercel project, and the status column of the record it worked on |
| Did a supplier import work | Import history on the supplier's page, from `scrape_runs` |
| Did something reach Xero | Recent Activity on the Accounting screen, from `xero_sync_log` |
| Who did something | The project's Activity page, from `audit_log` |
| Who signed in and from where | Team pages and Settings, Security, from `sign_in_events` |
| How fast is it | Speed Insights in Vercel |
| How much is it used | Analytics in Vercel |
| How much is AI costing | The AI Gateway page in Vercel |

## Request Errors

`instrumentation.ts` exports `onRequestError`. Every error thrown while serving a request is written as one JSON line.

| Field | Meaning |
|---|---|
| `level` | `error` |
| `event` | `request_error` |
| `digest` | The reference shown to the person on the error page |
| `message` | The error message |
| `path` | The request path without its query string |
| `method` | The request method |
| `route` | The route pattern, such as `/projects/[projectId]/schedule` |
| `kind` | The kind of route, as Next.js reports it in `routeType` |
| `stack` | The first eight lines of the stack |

`app/error.tsx` shows the person "Reference:" followed by the digest. When someone reports a problem, ask for that reference and search the logs for it.

The query string is left out of `path` on purpose, so tokens in addresses are not logged.

## Other Log Lines Worth Knowing

These are written with `console.error` or `console.warn` and can be searched for by their text.

| Text | Meaning |
|---|---|
| `Sign in code request flagged as automated` | The bot check judged a code request automated. The entry says whether it was blocked |
| `Bot check failed` | The bot check itself errored. The sign in went ahead |
| `Background job could not be queued, running it directly` | Workflow could not be reached. The job ran after the response instead |
| `Background job failed` | A job run that way failed |
| `Scheduled import could not start` | The hourly job could not start a supplier import |
| `Sign in record failed` | A sign in could not be recorded. The sign in still worked |
| `Text message was not accepted` or `Text message failed` | The SMS provider refused or could not be reached. The email still went |
| `Recording a card payment in Xero failed` | A card payment was received but could not be recorded in Xero. The payment row shows `failed` with the reason |
| `Inbox count failed` | The bell count could not be read. The page still showed |
| `Moving the project stage on failed` | An automatic stage change failed. The action that triggered it still succeeded |

Many of these follow one pattern in the code: a side effect that fails is logged and does not undo the main action.

## Records in the Database

| Table | Shown On | Useful For |
|---|---|---|
| `scrape_runs` | Supplier page, import history | Pages fetched, products seen and new, prices changed, discontinued, proxy requests, a log of messages and any error |
| `xero_sync_log` | Accounting screen, Recent Activity | Each send to and read from Xero, whether it worked and the message |
| `audit_log` | Project Activity page | Who did what and when |
| `sign_in_events` | Team pages, Security page | Sign ins and failed codes with device and approximate place |
| Status and `error` columns on documents, plans, renders, schemes, site visits | The screen for each | Why a background job failed. Each offers a retry |
| `card_payments.xero_status` and `xero_error` | Accounting and money screens | Card payments not yet recorded in Xero |
| `invoices.sync_error`, `bills.sync_error` | Money page | Why a document did not reach Xero |

## Scheduled Jobs

Each cron route answers with a small JSON summary that appears in the logs. See [Webhooks and Cron](../reference/webhooks-and-cron.md) for the fields.

| If | Then |
|---|---|
| A cron route answers 401 | `CRON_SECRET` is not set on the project, or does not match |
| `scrape-due` reports `due` above `started` | Some suppliers were skipped because an import was already queued or running, or a start failed |
| `xero-sync` writes a failed `daily.check` entry | Open Recent Activity on the Accounting screen for the message |

## Things To Watch Regularly

| Watch | Why |
|---|---|
| AI spend | Renders are the main cost. Set a monthly budget and an alert on the AI Gateway page |
| Supplier imports marked `partial` or `failed` | A site may have changed or started blocking requests |
| A supplier import stuck as `running` | A stalled run is only closed when someone starts a manual import for that supplier. Until then scheduled imports for it are skipped |
| Card payments with `xero_status` of `failed` | They need recording in Xero by hand or a retry |
| Xero connection status `needs_reconnect` | Xero has stopped accepting the saved sign in. A studio admin must reconnect |
| Database size and backup history | Depends on the database plan |

## What Is Not in Place

- No alerting is defined in the repository. Alerts, if any, are set up in Vercel.
- No uptime check is defined in the repository.
- No error tracking service is wired in.

## Related

- [Troubleshooting](troubleshooting.md)
- [Background Work](../architecture/background-work.md)
- [Launch Runbook](../LAUNCH.md)
