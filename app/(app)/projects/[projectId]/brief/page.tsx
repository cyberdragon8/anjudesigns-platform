import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeader } from "@/components/shell/page-header";
import { secondAction } from "@/components/projects/workspace/ui";
import { Panel } from "@/components/ui/panel";
import { loadProject } from "@/lib/projects/load";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Brief" };

function Part({ title, text, empty }: { title: string; text: string | null; empty: string }) {
  return (
    <Panel title={title}>
      {text ? <p className="max-w-3xl whitespace-pre-line text-[15px] leading-relaxed">{text}</p> : <p className="text-muted-foreground">{empty}</p>}
    </Panel>
  );
}

/** What the client wants, in one place to read. The words are changed under Project, Details. */
export default async function BriefPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { project } = await loadProject(params);
  const base = `/projects/${project.id}`;
  return (
    <>
      <SectionHeader title="Brief" intro="What the client wants, the scope of work and the must haves. Every scheme and selection follows it." route="/projects/[projectId]/brief">
        <Link href={`${base}/edit`} className={secondAction}>
          Edit Brief
        </Link>
      </SectionHeader>
      <div className="rise grid gap-5">
        <Part title="Design Brief" text={project.brief} empty="No brief yet. Write what the client wants, in their own words." />
        <Part title="Scope of Work" text={project.scope} empty="No scope yet. List the rooms and the work included." />
        <Part title="Constraints and Must Haves" text={project.constraints} empty="Nothing added yet. Note anything that must stay, or must be avoided." />
      </div>
    </>
  );
}
