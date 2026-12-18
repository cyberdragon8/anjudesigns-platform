# Team, Branding and Security

Three settings areas look after the studio itself. Team is where studio admins add people, set roles and watch sign-in activity. Branding sets the logos and colours used on client facing material. Security is each person's own page for passkeys, devices and sign-in history.

## What It Does

**Team** (studio admins)

- Add a designer or studio admin by name and email. They are emailed a link and sign in with a one time code. There are no passwords.
- Change a role, remove a person, rename them, or resend the welcome email.
- See each person's status (Invited, Active or Inactive), last sign in, device and approximate location.
- Open a person to see their sign-in history, signed in devices and passkeys.
- Sign a device out, sign a person out everywhere, or remove a lost passkey.
- See clients and which projects each can access.
- See recent team activity and a table of what each role can do.

**Branding** (studio admins)

- Upload a logo for light backgrounds and one for dark backgrounds.
- Set a primary and an accent colour.

**Security** (everyone, for their own account)

- A checklist: email codes on, passkey added, devices signed in, failed attempts this month.
- Add, rename and remove passkeys. A passkey lets a person sign in with a fingerprint, face or device PIN instead of an email code.
- See signed in devices and sign out any but the current one.
- See their own sign-in history.

## User Flow

```mermaid
flowchart TD
  A[Studio admin opens Team] --> B[Add a team member]
  B --> C[Welcome email sent]
  C --> D[Person signs in with an email code]
  D --> E[Person opens Security]
  E --> F[Adds a passkey]
  F --> G[Notice email sent to the person]
  A --> H[Open a team member]
  H --> I[Review sign-in history and devices]
  I --> J[Sign out a device or remove a passkey]
  A --> K[Change role or remove person]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/settings/team` | Team list, clients, add a member, recent activity, roles table | `studio.manage_team` |
| `/settings/team/[userId]` | One person: profile, sign-in history, devices, passkeys, permissions, client access | `studio.manage_team` |
| `/settings/branding` | Logos and colours | `studio.manage_branding` |
| `/settings/security` | The signed in person's own security page | Everyone signed in |
| `/api/branding/logo` | Logo upload, POST | `studio.manage_branding` |
| `/api/branding/[studioId]/[which]` | Serves a studio logo, `light` or `dark` | Public, no sign in |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/settings/team/actions.ts` | `inviteTeamMember`, `resendInvite`, `changeTeamRole`, `removeTeamMember`, `renameMember`, `signOutMemberSession`, `signOutMemberEverywhere`, `removeMemberPasskey` |
| `lib/team/queries.ts` | Member summaries, member detail, sign-in history, active sessions, recent team activity |
| `lib/team/rules.ts` | Pure rules: member status, relative time, sign-in record retention. Unit tested in `tests/team.test.ts` |
| `lib/team/view.ts` | Turns stored records into the words the pages show |
| `lib/auth/permissions.ts` | Roles, the permission matrix and the plain language labels shown in the roles table |
| `lib/auth/sign-in-tracking.ts`, `lib/auth/device.ts` | Records each sign in and reads the device and place |
| `app/(app)/settings/security/actions.ts` | `signOutMySession` |
| `components/security/passkey-manager.tsx` | Passkey add, rename and remove through the Better Auth client |
| `app/(app)/settings/branding/actions.ts` | `saveBranding` |
| `app/api/branding/logo/route.ts` | Logo upload |
| `lib/validation/team.ts`, `lib/validation/branding.ts` | Zod schemas |

## Data Touched

| Table | How It Is Used |
|---|---|
| `users` | Created on invite with the email marked verified. Name can be changed by an admin |
| `memberships` | The person's role in the studio. Deleted on removal |
| `sessions` | Listed as signed in devices. Deleted to sign a device out |
| `passkeys` | Listed, and deleted to remove one |
| `sign_in_events` | One row per sign in or wrong code, with method, device and approximate place |
| `project_members` | Which projects each client can access |
| `studio_branding` | Logo paths and addresses, primary and accent colours |
| `audit_log` | Team, security and branding changes, shown as recent team activity |

## Permissions

| Action | Required |
|---|---|
| Everything on the Team pages | `studio.manage_team` |
| Branding and logo upload | `studio.manage_branding` |
| Own Security page, own passkeys, sign out own devices | Any signed in person |

Only studio admins hold `studio.manage_team` and `studio.manage_branding`. Team roles offered are Designer and Studio Admin. The Client role is given by inviting someone to a project, not from the Team page. The full matrix is in [Authorisation](../architecture/authorisation.md).

## How It Works

### Adding a Team Member

`inviteTeamMember` looks the email up.

| Situation | Result |
|---|---|
| No account | A user is created and given the chosen role in this studio |
| Account with no membership | Given the chosen role here |
| Already a client of this studio | Their membership role changes to the team role. Project invitations are kept |
| Already on this team | Refused: already on your team |
| Belongs to another studio | Refused: cannot be added here yet |

The welcome email links to the sign in page. If the email fails, the member is still added and the action reports `emailed: false`.

### Role Changes and Removal

- A person cannot change their own role or remove themselves.
- The last studio admin cannot be demoted or removed. A studio must always have at least one.
- Removing a person deletes their membership and every one of their sessions, so they are signed out everywhere at once.

### Member Status

| Status | Rule |
|---|---|
| Invited | Has never signed in |
| Active | Seen within the last 30 days |
| Inactive | Nothing for 30 days or more |

Last seen is the latest of their sign ins and session activity.

### Sign-In Records

Every new session records a `sign_in_events` row through a Better Auth database hook: the method (email code or passkey), browser, operating system, device type, network address, and the approximate city, region and country taken from the hosting platform's location headers. A wrong or expired code for a real account is recorded as a failed attempt. Unknown email addresses are not recorded. Recording never blocks a sign in.

The pages show the network address with its last part hidden. Records are kept for twelve months, then deleted by the daily `/api/cron/presentation-reminders` job. The member page and the Security page show the last 50 entries.

### Devices and Passkeys

- An admin can end any one of a person's sessions, or all of them. For their own account, "everywhere" keeps the device in use.
- The device being used now cannot be signed out from these lists. The menu's Sign Out is used instead.
- An admin can remove a person's passkey if a device is lost. The email code always still works, so nobody is locked out.
- When a person adds a passkey they are emailed a notice, so one added by someone else is noticed. Adding and removing are written to the audit log.

### Branding

Colours must be six digit hex values. `saveBranding` upserts the studio's row.

Logo upload accepts a file up to 2 MB. The file's content is sniffed, not its name. PNG, JPG and WebP are accepted. GIF is refused, and vector files are refused because they can carry scripts. The file is stored in the private store under `studios/{studioId}/branding/`, the previous file is deleted, and the stored address includes a short version marker so browsers and emails never show a stale logo.

Logos are served without sign in from `/api/branding/[studioId]/[which]`, because they appear on client presentations, emails and PDFs. The route serves only the two logo files, with a long cache life.

## Edge Cases and Limits

- Team pages list clients but do not invite them. Clients are invited from a project's Presentations page.
- The rename action works on anyone in the studio, team or client.
- Roles are fixed. There are no custom roles or per person permissions.
- The location shown is approximate and comes from the network. It is never a precise position.
- A tooltip in `lib/help/tips.ts` says an SVG logo gives the sharpest result, but the upload route refuses vector files. The route is the behaviour in force.
- Passkeys belong to the web address they were made on. One made on a preview address will not work on the production address.
- Sign-in history depends on the hosting platform's headers. Locally, location shows as unknown.

## Related

- [Authentication](../architecture/authentication.md)
- [Authorisation](../architecture/authorisation.md)
- [Multi-Tenancy](../architecture/multi-tenancy.md)
- [File Storage](../architecture/storage.md)
- [Client Portal](client-portal.md)
- [Help Centre](help-centre.md)
- [Server Actions](../reference/server-actions.md)
- [Data Model](../DATA-MODEL.md)
