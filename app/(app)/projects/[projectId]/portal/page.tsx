import { and, desc, eq, max } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeader } from "@/components/shell/page-header";
import { emptyLine, quiet, secondAction, textAction } from "@/components/projects/workspace/ui";
import { Panel, PanelList, PanelRow } from "@/components/ui/panel";
import { db } from "@/lib/db";
import { projectMembers, sessions, users } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";
import { loadProject } from "@/lib/projects/load";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Portal" };

const seen = [
  "Where the project is up to",
  "Presentations to review and approve",
  "Proposals and documents to sign",
  "Invoices to pay, by card if you allow it",
  "Messages with the studio",
];

/** Who on the client side can sign in to see this project, and what they see. Access is managed on the client. */
export default async function PortalPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project, client } = await loadProject(params);
  const base = `/projects/${project.id}`;
  const people = await db
    .select({ id: users.id, name: users.name, email: users.email, invitedAt: projectMembers.createdAt, lastSeen: max(sessions.updatedAt) })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .leftJoin(sessions, eq(sessions.userId, users.id))
    .where(and(eq(projectMembers.studioId, ctx.studio.id), eq(projectMembers.projectId, project.id)))
    .groupBy(users.id, users.name, users.email, projectMembers.createdAt)
    .orderBy(desc(max(sessions.updatedAt)));
  const manage = client ? `/clients/${client.id}#portal` : `${base}/edit`;

  return (
    <>
      <SectionHeader title="Portal" intro="The client signs in with an emailed code to follow the project. They never see costs or margin." route="/projects/[projectId]/portal">
        <Link href={manage} className={secondAction}>
          {client ? "Manage Portal Access" : "Add the Client"}
        </Link>
      </SectionHeader>

      <div className="rise grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Who Can Sign In" flush={people.length > 0}>
          {people.length ? (
            <PanelList label="People with portal access">
              {people.map((p) => (
                <PanelRow key={p.id}>
                  <span className="min-w-0">
                    <span className="block font-medium">{p.name}</span>
                    <span className={`block break-all ${quiet}`}>{p.email}</span>
                  </span>
                  <span className={quiet}>{p.lastSeen ? `Last signed in ${formatTimestamp(p.lastSeen)}` : `Invited ${formatTimestamp(p.invitedAt)}, not signed in yet`}</span>
                </PanelRow>
              ))}
            </PanelList>
          ) : (
            <p className={emptyLine}>
              {client ? "Nobody has access yet. Invite the client from their page." : "This project has no client yet. Add one under Details, then invite them."}{" "}
              <Link href={manage} className={textAction}>
                {client ? "Invite the Client" : "Add the Client"}
              </Link>
            </p>
          )}
        </Panel>
        <Panel title="What the Client Sees">
          <ul className="grid gap-1.5 text-[15px]">
            {seen.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
