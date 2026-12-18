import type { Metadata } from "next";
import Link from "next/link";
import { ActivityTimeline } from "@/components/projects/activity-timeline";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { loadProjectActivity } from "@/lib/projects/activity";
import { loadProject } from "@/lib/projects/load";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Activity" };

// The most entries shown at once. A project rarely gets near this, and the newest are what matter.
const LIMIT = 500;

export default async function ActivityPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const showCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const activity = await loadProjectActivity(ctx.studio.id, project.id, { limit: LIMIT, canSeeCosts: showCosts });

  return (
    <>
      <Link href={`/projects/${project.id}`} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="Activity" intro="Everything that has happened on this project, newest first." route="/projects/[projectId]/activity" />
      </div>
      <Panel className="rise">
        <ActivityTimeline items={activity.items} />
        {activity.more ? <p className="mt-8 text-sm text-muted-foreground">Showing the latest {LIMIT.toLocaleString("en-AU")} entries.</p> : null}
      </Panel>
    </>
  );
}
