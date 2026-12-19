import { History } from "lucide-react";
import type { StudioActivity } from "@/lib/dashboard/activity";
import { whenLabel } from "@/lib/inbox/group";
import { DashCard, DashFigure, DashRow, FigureRow, Quiet } from "./parts";

// Studio: how much is moving across the studio, and the latest work on every project.

export type StudioNumbers = { inProgress: number; chosenSchemes: number; selectionsChosen: number; published: number; rendersThisMonth: number; teamUpdates: number; teamPeople: number };

export function StudioSection({ figures, activity, now }: { figures: StudioNumbers | null; activity: StudioActivity[]; now: Date }) {
  return (
    <div data-guide="dashboard.studio" className="grid gap-5">
      {figures ? (
        <DashCard title="At a Glance" label="At a glance">
          <FigureRow label="Studio figures" className="md:grid-cols-3">
            <DashFigure label="Projects in Progress" value={String(figures.inProgress)} href="/projects" />
            <DashFigure label="Rooms With a Scheme" value={String(figures.chosenSchemes)} sub="A scheme the client chose" />
            <DashFigure label="Selections Chosen" value={String(figures.selectionsChosen)} sub="Items with a chosen product, on running projects" />
            <DashFigure label="Presentations Shared" value={String(figures.published)} sub="Shared with clients now" />
            <DashFigure label="Renders This Month" value={String(figures.rendersThisMonth)} />
            <DashFigure label="Team Activity" value={String(figures.teamUpdates)} sub={figures.teamUpdates ? `Updates by ${figures.teamPeople} ${figures.teamPeople === 1 ? "person" : "people"} in the last seven days` : "No project updates in the last seven days"} />
          </FigureRow>
        </DashCard>
      ) : null}

      <DashCard title="Recent Activity" label="Recent activity">
        {activity.length ? (
          <ol aria-label="Latest activity across projects" className="divide-y divide-border/60">
            {activity.map((a) => (
              <DashRow key={a.id} href={a.href ?? `/projects/${a.projectId}`} icon={History} title={a.projectName} detail={a.text} meta={whenLabel(a.at.toISOString(), now)} />
            ))}
          </ol>
        ) : (
          <Quiet>Work on projects shows here as it happens.</Quiet>
        )}
      </DashCard>
    </div>
  );
}
