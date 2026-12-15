import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { listTeam } from "./actions";
import { InviteTeamMember, TeamList } from "./team-forms";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const ctx = await requirePermission("studio.manage_team");
  const team = (await listTeam(ctx.studio.id)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <PageHeader title="Team" intro="Who works in your studio and what each person can do." route="/settings/team" />
      <TeamList members={team.map((m) => ({ membershipId: m.membershipId, name: m.name, email: m.email, role: m.role as "studio_admin" | "designer", isYou: m.userId === ctx.user.id }))} />
      <section className="mt-14">
        <h2 className="mb-6 text-2xl">Add a Team Member</h2>
        <InviteTeamMember />
      </section>
    </>
  );
}
