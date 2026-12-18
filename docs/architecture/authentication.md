# Authentication

How people prove who they are. Studio Anju has no passwords. People sign in with a one time code sent by email, or with a passkey they have added to their account.

A passkey is a sign in credential held by a device or password manager, unlocked with a fingerprint, face or device PIN. Only its public half is stored by the app.

## At a Glance

| Topic | Detail |
|---|---|
| Library | Better Auth, configured in `lib/auth/index.ts` |
| Ways in | Email one time code (`emailOTP` plugin), passkey (`@better-auth/passkey`) |
| Accounts | By invitation only. `disableSignUp` is on, so a code request for an unknown address creates nothing |
| Code | Six digits, stored hashed, ten minute life, five attempts |
| Session | Fourteen days, refreshed at most once a day, stored in Postgres, carried in an http only cookie |
| Client | `lib/auth/client.ts` creates the browser client with the same two plugins |
| Handler | `app/api/auth/[...all]/route.ts` |
| Sign in screen | `app/(auth)/sign-in/` |

One time presentation links and signing links are separate from accounts. They are covered in [Presentations and Approvals](../features/presentations-and-approvals.md) and [E-Signature](e-signature.md).

## How an Account Comes to Exist

There is no sign up screen. A `users` row is created in one of three ways.

| Way | Code | Role Given |
|---|---|---|
| Seed script | `scripts/seed.ts`, run with `pnpm db:seed` and `SEED_ADMIN_EMAILS` | `studio_admin`. The first address in the list is also made `super_admin` when its account is created by the seed |
| Team invitation | `inviteTeamMember` in `app/(app)/settings/team/actions.ts` | `studio_admin` or `designer` |
| Client invitation to a project | `inviteClient` in `app/(app)/projects/presentation-actions.ts` | `client`, plus a `project_members` row |

Each creates the person with `email_verified` set to true and sends an email with a link to `/sign-in`. They then sign in with a code like everyone else.

## Sign In With an Email Code

```mermaid
sequenceDiagram
  actor U as Person
  participant F as Sign in form
  participant H as Auth route handler
  participant BA as Better Auth
  participant DB as Postgres
  participant M as Email

  U->>F: Enter email address
  F->>H: POST send verification code
  H->>H: Bot check on Vercel
  H->>BA: Pass on
  BA->>DB: Count the request for this network address
  BA->>DB: Count codes for this email address
  alt Address has an account
    BA->>DB: Store hashed code in verifications
    BA->>M: Send the code
    M-->>U: Six digit code
  else Unknown address
    BA-->>H: Nothing is created or sent
  end
  H-->>F: Same answer either way
  U->>F: Enter the code
  F->>H: POST sign in with code
  H->>BA: Check code and attempts
  BA->>DB: Create session
  BA->>DB: Record sign in event
  H-->>F: Session cookie
  F->>U: Go to /dashboard
```

Notes:

- The screen says the same thing whether or not the address has an account, so it cannot be used to find out who has one.
- Per address limit: no more than five codes to one email address in fifteen minutes. This is enforced in `sendVerificationOTP` through `allowRequest`.
- Without `RESEND_API_KEY` outside production, the email is printed to the terminal instead of sent. See [Email and SMS](email-and-sms.md).
- A wrong or expired code for a real account is recorded as a failed sign in. Unknown addresses are not recorded.

## Sign In With a Passkey

```mermaid
sequenceDiagram
  actor U as Person
  participant F as Sign in form
  participant D as Device or password manager
  participant H as Auth route handler
  participant DB as Postgres

  U->>F: Choose passkey sign in
  F->>H: Ask for a challenge
  H-->>F: Challenge
  F->>D: Ask the device to sign it
  D-->>U: Fingerprint, face or PIN
  D-->>F: Signed challenge
  F->>H: Verify
  H->>DB: Look up the public key and check the signature
  H->>DB: Create session and record sign in event
  H-->>F: Session cookie
  F->>U: Go to /dashboard
```

## Adding and Removing a Passkey

- A passkey can only be added by someone who is already signed in, on `/settings/security`. Accounts therefore stay by invitation only.
- When one is added, the person is emailed (`lib/email/passkey-added.ts`) and an `audit_log` entry `security.passkey_added` is written. If someone else added it, the owner finds out.
- Removing one writes `security.passkey_removed`. A studio admin can also remove a team member's passkey from the Team pages.
- Email codes cannot be turned off, so there is always a way back in.
- A passkey is tied to the site address it was made on. The relying party id is `PASSKEY_RP_ID`, or the host of the base address when that is not set. Passkeys made on a preview address do not work on the production address.

## Base Address and Trusted Origins

`lib/auth/index.ts` works out the address the app is served from in this order:

1. `BETTER_AUTH_URL`
2. On Vercel production, the project's production address
3. On other Vercel deployments, the deployment address
4. `http://localhost:3000`

Trusted origins are the app host on the root domain, plus the Vercel deployment, branch and production addresses when present.

## Sessions

| Setting | Value |
|---|---|
| Life | 14 days (`expiresIn`) |
| Refresh | At most once every 24 hours (`updateAge`) |
| Storage | `sessions` table |
| Cookie | `better-auth.session_token`, with the `__Secure-` prefix on https |

`lib/auth/session.ts` turns a session into a context:

| Function | Returns | When There Is No Session |
|---|---|---|
| `getContext()` | `{ user, studio, role }` or `null` | Returns `null` |
| `requireContext()` | The context | Redirects to `/sign-in` |
| `requirePermission(action)` | The context | Redirects to `/sign-in`, or to `/dashboard` when the role lacks the permission |
| `getCurrentSessionId()` | The id of this session | Returns `null` |

Each is wrapped in React `cache`, so a request reads the session once however many places ask.

People can see their signed in devices on `/settings/security` and sign out any of them. A studio admin can sign a team member out of one device or everywhere.

## Sign In Records

Every new session writes a row to `sign_in_events` through a Better Auth database hook (`lib/auth/sign-in-tracking.ts`). A failed code for a real account writes one with `success` false.

| Recorded | Source |
|---|---|
| Method | `email_code`, `passkey` or `other`, from the auth route path |
| Device | Browser, operating system and device type, parsed from the user agent in `lib/auth/device.ts` |
| Approximate place | City, region and country from the location headers Vercel adds to each request. Never a precise location |
| Network address | From the session, or the first entry of `x-forwarded-for`. Shown masked on screen |

Recording never blocks a sign in. A failure to record is logged and ignored. Records are kept for twelve months (`SIGN_IN_RETENTION_MONTHS` in `lib/team/rules.ts`) and deleted by the daily `presentation-reminders` cron route.

## Rate Limits on Sign In

Better Auth's own limits are counted in the `rate_limits` table, per network address. They are switched on only when `NODE_ENV` is `production`.

| What | Limit |
|---|---|
| Code requests from one network address | 6 per 5 minutes |
| Code attempts from one network address | 12 per 5 minutes |
| Passkey sign in attempts from one network address | 20 per 5 minutes |
| Passkey registration starts from one network address | 10 per 5 minutes |
| Any other auth route, per network address | 30 per minute |
| Codes sent to one email address | 5 per 15 minutes. This one is the app's own limit and is on in every environment unless `RATE_LIMITS=off` outside production |

## Bot Check

`instrumentation-client.ts` attaches Vercel BotID to the request that sends a sign in code. On Vercel, the handler asks for a verdict before passing the request on.

| Situation | Result |
|---|---|
| Not judged automated | Passed on |
| Judged automated, `BOTID_ENFORCE` not `1` | Logged with the text "flagged as automated", then passed on |
| Judged automated, `BOTID_ENFORCE=1` | Answered with 403 |
| The check itself fails | Logged, then passed on. A failure of the check never stops a sign in |
| Not running on Vercel | The check is skipped |

## Related

- [Authorisation](authorisation.md)
- [Multi-Tenancy](multi-tenancy.md)
- [Team, Branding and Security](../features/team-branding-and-security.md)
- [Security](../SECURITY.md)
- [Environment Variables](../ENVIRONMENT.md)
