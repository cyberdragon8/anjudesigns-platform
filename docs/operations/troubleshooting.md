# Troubleshooting

Common problems, what causes them and how to fix them. Each cause given here comes from the code. Start with [Monitoring](monitoring.md) to find out what happened.

## Local Development

| Symptom | Cause | Fix |
|---|---|---|
| "DATABASE_URL is not set" | `.env.local` is missing or was not pulled | Run `vercel env pull .env.local` |
| A page fails in development with an uncached data error | A page reads the session without opting out of the instant navigation check | Add `export const instant = false` to the page. See [Rendering and Caching](../architecture/rendering-and-caching.md) |
| No sign in email arrives locally | Without `RESEND_API_KEY`, emails are not sent | Read the code from the terminal running `pnpm dev` |
| "We could not send a code just now" | Too many codes to one address, or email sending failed | Wait fifteen minutes, or set `RATE_LIMITS=off` locally |
| Sign in says the code is not right, for an address you just typed | The address has no account. Sign up is off, and the screen says the same thing either way | Seed the address with `pnpm db:seed`, or invite it from Team |
| Signed in but sent straight back to sign in | The account has no membership | Check `memberships` for the user |
| Background jobs do not start locally | Node is older than 22.13. Workflow's local mode needs Node's built in SQLite | Run `nvm use` |
| A label focuses the wrong field, or a test clicks something invisible | Next.js keeps the previous page mounted and hidden, and an id is duplicated | Use `useId()` for element ids. Filter test locators to visible elements |
| `AGENTS.md` keeps changing | `next dev` rewrites its Next.js block | Commit it |
| Type errors about `PageProps` or `LayoutProps` | Route types are stale | Run `pnpm typecheck`, which runs `next typegen` first |
| `pnpm test` fails on help coverage after adding a page | The new route has no entry in `routeHelp` | Add it in `content/help/registry.ts` |
| `pnpm test` fails on studio isolation after adding a table | The table has no `studio_id` | Add the column, or list the table as shared with a reason |
| A mock switch has no effect | `NODE_ENV` is `production`, as it is in a production build and on previews | Mocks work only under `next dev` |

## Sign In

| Symptom | Cause | Fix |
|---|---|---|
| Nobody can sign in on production | `RESEND_API_KEY` is missing, so sending the code throws | Set the key and verify the sending domain |
| "Too many requests" | A sign in rate limit was reached | Wait. Limits are in [Security](../SECURITY.md) |
| A passkey stopped working after a domain change | A passkey is tied to the site address it was made on | Sign in with an email code and add a new passkey. Set `BETTER_AUTH_URL` before people add passkeys |
| Sign in works on one address and not another | The address is not a trusted origin | Trusted origins are the `app.` host and the Vercel deployment addresses. Check `NEXT_PUBLIC_ROOT_DOMAIN` |
| Real sign ins answer 403 | `BOTID_ENFORCE` is `1` and the bot check is flagging real people | Unset it, then search the logs for "flagged as automated" |
| A team invitation says the email belongs to another studio | A person can work in only one studio | Use a different address |

## Pages and Access

| Symptom | Cause | Fix |
|---|---|---|
| Not Found on a record that exists | It belongs to another studio, or the id is not a UUID | Expected. Records from other studios look the same as missing ones |
| Sent to the dashboard when opening a page | The role lacks the permission | See the matrix in [Authorisation](../architecture/authorisation.md) |
| A client is sent from the dashboard to their home | Clients have their own home | Expected |
| The Ordering and Money tabs are missing | They show only with `projects.view_costs` | Expected for anyone without it |
| A new top level page is reachable signed out, or not redirected from the public host | The path is not in `proxy.ts` | Add it to `appPaths` and `protectedPaths`. The server side check still protects it |

## Background Jobs

| Symptom | Cause | Fix |
|---|---|---|
| A document, plan or render sits in progress for a long time | The job failed before recording an outcome, or is still running | Use Retry on the record. Check Workflow runs in Vercel |
| A record shows Failed | The job recorded an error | Read the message on the record, then Retry |
| A product never appears in room schemes | Its look has not been described yet, or its type is not placeable | Wait for catalogue upkeep to finish, or check the product type |
| Scheduled imports stopped for one supplier | An earlier run is stuck as running, so the hourly job skips it | Start an import by hand from the supplier page. That closes a run older than three hours |
| An import stops early | It reached `max_products` or 400 steps | The run is marked as capped. Raise the limit in the supplier's import settings |
| An import finds no prices or sizes | The supplier's site does not publish them | Use a price list or enter them by hand |
| Scheduled jobs do nothing | `CRON_SECRET` is not set, so every call answers 401 | Set it on the project |

## Email and SMS

| Symptom | Cause | Fix |
|---|---|---|
| Supplier replies do not appear on the request | `INBOUND_EMAIL_DOMAIN` or `RESEND_WEBHOOK_SECRET` is not set, or the webhook is not pointed at the app | Set both and the webhook. Until then, paste the reply onto the request |
| Inbound webhook answers 401 | The signature or timestamp did not check out | Confirm the signing secret matches the one in the mail provider |
| Texts are not sent | The SMS keys are missing, or the number is not an Australian mobile | Set the keys. Only Australian mobile numbers are accepted |
| A client did not get a one time link by email | The platform does not email one time links. It gives the designer the link to send | Send the link yourself |

## Xero

| Symptom | Cause | Fix |
|---|---|---|
| The Accounting screen says Xero is not set up | `XERO_CLIENT_ID` or `XERO_CLIENT_SECRET` is missing | Set both |
| Xero refuses the connection over permissions | Xero offers the app different permission names | Set `XERO_SCOPES` to the names offered |
| The connection shows as needing reconnection | Xero has stopped accepting the saved sign in | A studio admin reconnects |
| Payments take a day to show | `XERO_WEBHOOK_KEY` is not set, so only the daily check runs | Set it, or use the refresh button |
| A document went to Xero without project tracking | Adding the project as a tracking option failed | Read the reason under Recent Activity |
| Tokens cannot be read after a key change | `CREDENTIALS_KEY` changed | Reconnect Xero and enter supplier logins again |

## Card Payments

| Symptom | Cause | Fix |
|---|---|---|
| No Pay by Card button | `STRIPE_SECRET_KEY` is not set | Set it |
| A payment was taken but the invoice still shows as owing | `STRIPE_WEBHOOK_SECRET` is missing or the webhook is not set up | Set up the webhook. The settings screen warns about this |
| A payment shows as received but not in Xero | Recording in Xero failed after the payment | Read `xero_error` on the payment. Check the card account is chosen on the Accounting screen |
| The webhook answers 404 | Card payments are off, or there is no signing secret | Set both variables |

## Files

| Symptom | Cause | Fix |
|---|---|---|
| Upload refused | Wrong file type, over the size limit, or the project is not in your studio | Limits are in [File Storage](../architecture/storage.md) |
| An image is rejected after upload | Its content is not a JPEG, PNG, WebP or GIF, whatever its name says | Export it again in one of those formats |
| A logo upload is refused | The route checks the file's contents and refuses vector files | Upload a raster image such as a PNG or JPEG |
| Pictures do not load in the browser | The content security policy blocks the source | Images load from the app's own routes. Check the route answers for a signed in studio member |

## Presentations and Signing

| Symptom | Cause | Fix |
|---|---|---|
| "This Presentation Is Not Available" | The link was already used on another device, was revoked, has expired, or the presentation was unpublished | Open it on the device first used, or send a new link |
| A client cannot see a presentation when signed in | They are not a member of the project, or it is not published | Invite them on the presentation's page and publish it |
| A proposal cannot be edited | It is locked while a signing request is out or signed | Cancel the request first |
| Signing is refused because the document has changed | The document is rebuilt and compared with the stored hash before signing | Cancel the request and send the document again |

## Still Stuck

1. Get the reference from the person's error screen.
2. Search runtime logs for it. The line shows the route, the message and the top of the stack.
3. Check the record's status and error columns.
4. Check [Status](../STATUS.md) for parts not yet proven against the real service.

## Related

- [Monitoring](monitoring.md)
- [Testing](testing.md)
- [Environment Variables](../ENVIRONMENT.md)
