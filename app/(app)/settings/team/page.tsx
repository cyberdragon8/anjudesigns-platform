import { Check, Minus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TeamLearnProgress } from "@/components/learn/team-progress";
import { PageHeader } from "@/components/shell/page-header";
import { DeviceIcon } from "@/components/team/device-icon";
import { EmptyState, Panel } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { actionLabels, allActions, permissionsFor, roleLabels, type StudioRole } from "@/lib/auth/permissions";
import { deviceLabel, locationLabel } from "@/lib/auth/device";
import { requirePermission } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { dayHeading, feedLine, personName, showInFeed, snapshotOf } from "@/lib/team/people";
import { loadMembers, loadTeamPanels, recentTeamActivity, teamActivityLabels } from "@/lib/team/queries";
import { teamProgress } from "@/lib/learn/queries";
import { memberStatus, relativeTime } from "@/lib/team/rules";
import { activityFor, activitySentence, asDeviceType, signInRow, upperFirst } from "@/lib/team/view";
import { ActivityFeed, type FeedItem } from "./activity-feed";
import { Avatar, InviteTeamMember, StatusPill, TeamList, type TeamRow } from "./team-forms";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Team" };

const DAY = 24 * 60 * 60 * 1000;
const roles: StudioRole[] = ["studio_admin", "designer", "client"];

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const ctx = await requirePermission("studio.manage_team");
  const [everyone, activity, { open }, learning] = await Promise.all([loadMembers(ctx.studio.id), recentTeamActivity(ctx.studio.id, 60), searchParams, teamProgress(ctx.studio.id)]);
  const now = new Date();
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const staff = everyone.filter((m) => m.role !== "client").sort(byName);
  const clients = everyone.filter((m) => m.role === "client").sort(byName);
  // What each person's row shows when it is opened, read for the whole team at once.
  const panels = await loadTeamPanels(ctx.studio.id, staff.map((m) => m.userId));
  const adminCount = staff.filter((m) => m.role === "studio_admin").length;

  const rows: TeamRow[] = staff.map((m) => ({
    membershipId: m.membershipId,
    userId: m.userId,
    name: m.name,
    email: m.email,
    role: m.role as TeamRow["role"],
    isYou: m.userId === ctx.user.id,
    status: memberStatus(m.lastSeen, now),
    lastActive: m.lastSeen ? upperFirst(relativeTime(m.lastActive ?? m.lastSeen, now)) : "Never",
    lastSignIn: m.lastSignIn
      ? {
          ago: relativeTime(m.lastSignIn.at, now),
          device: deviceLabel(m.lastSignIn.browser, m.lastSignIn.os, m.lastSignIn.deviceType),
          deviceType: asDeviceType(m.lastSignIn.deviceType),
          location: locationLabel(m.lastSignIn.city, m.lastSignIn.country),
        }
      : null,
    passkeys: m.passkeys,
    sessions: m.activeSessions,
    panel: {
      addedLine: (() => {
        const added = panels.added.find((a) => a.targetId === m.userId);
        return added ? `Added by ${added.actorName ?? "a former member"} on ${formatTimestamp(added.at)}` : `In the studio since ${formatTimestamp(m.joinedAt)}`;
      })(),
      signIns: (panels.signIns.get(m.userId) ?? []).map((e) => signInRow(e, now)),
      passkeys: panels.keys.filter((k) => k.userId === m.userId).map((k, i) => ({ id: k.id, name: k.name?.trim() || `Passkey ${i + 1}`, added: k.createdAt ? formatTimestamp(k.createdAt) : null })),
      activity: activityFor(panels.activity, m.userId).map((a) => ({ id: a.id, text: activitySentence({ ...a, actorName: personName(a.actorName, snapshotOf(a.meta, "actor"), a.actorId != null) }, m.userId, roleLabels), when: `${formatTimestamp(a.at)}, ${relativeTime(a.at, now)}` })),
      blocked: m.userId === ctx.user.id ? "You cannot remove yourself. Ask another studio admin." : m.role === "studio_admin" && adminCount <= 1 ? "A studio needs at least one studio admin, so the only studio admin cannot be removed." : null,
    },
  }));
  // Changes made by or about test accounts are left out for real people. See showInFeed.
  const feed: FeedItem[] = activity
    .map((a) => feedLine(a, teamActivityLabels, roleLabels))
    .filter((line) => showInFeed(line.emails, ctx.user.email))
    .map((line) => ({ id: line.id, kind: line.kind, actor: line.actor, verb: line.verb, subject: line.subject, rest: line.rest, day: dayHeading(line.at, now), time: upperFirst(relativeTime(line.at, now)) }));

  const admins = staff.filter((m) => m.role === "studio_admin").length;
  const designers = staff.filter((m) => m.role === "designer").length;
  const clientsWithAccess = clients.filter((m) => m.projects.length).length;
  const recent = everyone.filter((m) => m.lastSignInAt && now.getTime() - m.lastSignInAt.getTime() < 7 * DAY).length;
  const noPasskey = staff.filter((m) => m.passkeys === 0).length;
  const invited = rows.filter((r) => r.status === "invited").length;

  return (
    <>
      <PageHeader title="Team" intro="Who works in your studio, what each person can do, and where and how they sign in." route="/settings/team" />

      <dl className="rise mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border/70 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Members", value: staff.length, sub: invited ? `${invited} not signed in yet` : "All signed in" },
          { label: "Studio Admins", value: admins, sub: "Team, branding, accounts" },
          { label: "Designers", value: designers, sub: "Projects and costs" },
          { label: "Clients", value: clientsWithAccess, sub: `with access, of ${clients.length}` },
          { label: "Active This Week", value: recent, sub: `of ${everyone.length} people` },
          { label: "Without a Passkey", value: noPasskey, sub: noPasskey ? "email codes only" : "Everyone has one", warn: noPasskey > 0 },
        ].map((f) => (
          <div key={f.label} className="bg-card px-4 py-3.5">
            <dt className="text-xs text-muted-foreground">{f.label}</dt>
            <dd className={cn("mt-0.5 font-heading text-[1.75rem] leading-none", f.warn && "text-destructive")}>{f.value}</dd>
            <p className="mt-1.5 truncate text-[11.5px] text-muted-foreground">{f.sub}</p>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 sm:gap-8">
        <Panel flush className="rise overflow-hidden" title="Team" description="Designers and studio admins. Select a person to see their access, sign ins and security, or open their full page.">
          <TeamList members={rows} initialOpen={open ?? null} />
        </Panel>

        <TeamLearnProgress people={learning.filter((p) => p.role !== "client") as { id: string; name: string; role: StudioRole; records: typeof learning[number]["records"] }[]} />

        <Panel flush className="rise overflow-hidden" title="Clients" description="Clients see only the projects they are invited to, and never see trade cost or margin. Invite or remove them from a project's Presentations page.">
          {clients.length ? (
            <ul aria-label="Clients" className="divide-y divide-border/70">
              {clients.map((c) => {
                const status = memberStatus(c.lastSeen, now);
                return (
                  <li key={c.membershipId} className="grid gap-x-4 gap-y-2 px-5 py-4 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.4fr)_auto] lg:items-center">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <Avatar name={c.name} />
                      <p className="min-w-0">
                        <Link href={`/settings/team/${c.userId}`} className="font-heading text-xl leading-tight underline-offset-4 hover:underline">
                          {c.name}
                        </Link>
                        <span className="block truncate text-sm text-muted-foreground">{c.email}</span>
                      </p>
                    </div>
                    <div className="text-sm">
                      <span className="text-xs text-muted-foreground lg:hidden">Projects </span>
                      {c.projects.length ? (
                        <span className="flex flex-wrap gap-x-3 gap-y-1">
                          {c.projects.map((p) => (
                            <Link key={p.id} href={`/projects/${p.id}`} className="underline underline-offset-4">
                              {p.name}
                            </Link>
                          ))}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">No projects</span>
                      )}
                    </div>
                    <div className="text-sm">
                      {c.lastSignIn ? (
                        <span className="inline-flex items-center gap-1.5">
                          <DeviceIcon type={asDeviceType(c.lastSignIn.deviceType)} />
                          {deviceLabel(c.lastSignIn.browser, c.lastSignIn.os, c.lastSignIn.deviceType)}, {relativeTime(c.lastSignIn.at, now)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{c.lastSeen ? `Last active ${relativeTime(c.lastSeen, now)}` : "Never signed in"}</span>
                      )}
                    </div>
                    <div>
                      <StatusPill status={status} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-6 py-6 sm:px-8">
              <EmptyState icon={Users} title="No Clients Yet">
                Invite a client from a project&apos;s Presentations page. They will appear here with the projects they can see.
              </EmptyState>
            </div>
          )}
        </Panel>

        <div className="grid gap-6 sm:gap-8 xl:grid-cols-2">
          <Panel className="rise" title="Add a Team Member" description="They sign in with a one time code sent by email. There is no password.">
            <InviteTeamMember taken={staff.map((m) => m.email.toLowerCase())} />
          </Panel>

          <Panel flush className="rise overflow-hidden" title="Recent Team Activity" description="Who was added, removed or signed out, and changes to roles and passkeys.">
            <ActivityFeed items={feed} />
          </Panel>
        </div>

        <Panel flush className="rise overflow-hidden" title="Roles and Permissions" description="What each role can do. Roles are fixed so everyone knows where they stand.">
          <div className="overflow-x-auto">
            <table aria-label="Roles and permissions" className="w-full min-w-[36rem] text-sm">
              <thead className="bg-muted/40">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:pl-8">
                    Permission
                  </th>
                  {roles.map((r) => (
                    <th key={r} scope="col" className="w-32 px-4 py-3 text-center text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      {roleLabels[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {allActions.map((action) => (
                  <tr key={action}>
                    <th scope="row" className="px-6 py-3.5 text-left font-normal sm:pl-8">
                      <span className="block font-medium">{actionLabels[action].name}</span>
                      <span className="block text-muted-foreground">{actionLabels[action].detail}</span>
                    </th>
                    {roles.map((r) => (
                      <td key={r} className="px-4 py-3.5 text-center">
                        {permissionsFor(r).includes(action) ? (
                          <>
                            <Check aria-hidden className="mx-auto size-4 text-foreground" strokeWidth={2} />
                            <span className="sr-only">Yes</span>
                          </>
                        ) : (
                          <>
                            <Minus aria-hidden className="mx-auto size-4 text-muted-foreground/60" strokeWidth={1.7} />
                            <span className="sr-only">No</span>
                          </>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-border/70 px-6 py-4 text-sm text-muted-foreground sm:px-8">
            Clients only see client prices. Trade cost, supplier discounts and studio margin are hidden from them everywhere. See{" "}
            <Link href="/help/roles-and-permissions" className="underline underline-offset-4">
              Roles and Permissions
            </Link>{" "}
            in Help.
          </p>
        </Panel>
      </div>
    </>
  );
}
