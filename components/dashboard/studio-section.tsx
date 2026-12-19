import type { StudioActivity } from "@/lib/dashboard/activity";
import { AtAGlanceCard, RecentActivityCard, type GlanceFigures } from "./cards";
import { DashCard, DashFigure, FigureRow } from "./parts";

// Studio: how much is moving across the studio, the tinted at a glance counts, and the latest work on every project.

export type StudioNumbers = GlanceFigures & { selectionsChosen: number; rendersThisMonth: number; teamUpdates: number; teamPeople: number };

export function StudioSection({ figures, activity, now }: { figures: StudioNumbers | null; activity: StudioActivity[]; now: Date }) {
  return (
    <div data-guide="dashboard.studio" className="grid gap-5">
      {figures ? (
        <DashCard title="Studio Figures" label="Studio figures">
          <FigureRow label="Studio figures" className="md:grid-cols-3">
            <DashFigure label="Projects in Progress" value={String(figures.inProgress)} href="/projects" />
            <DashFigure label="Rooms With a Scheme" value={String(figures.chosenSchemes)} sub="A scheme the client chose" />
            <DashFigure label="Selections Chosen" value={String(figures.selectionsChosen)} sub="Items with a chosen product, on running projects" />
            <DashFigure label="Presentations Shared" value={String(figures.published)} sub="Shared with clients now" />
            <DashFigure label="Renders This Month" value={String(figures.rendersThisMonth)} />
            <DashFigure label="Team Activity" value={String(figures.teamUpdates)} sub={figures.teamUpdates ? `Updates by ${figures.teamPeople} ${figures.teamPeople === 1 ? "person" : "people"} in the last seven days` : "No project updates in the last seven days"} subTone={figures.teamUpdates ? "sage" : undefined} />
          </FigureRow>
        </DashCard>
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        {figures ? <AtAGlanceCard figures={figures} /> : null}
        <RecentActivityCard activity={activity} now={now} />
      </div>
    </div>
  );
}
