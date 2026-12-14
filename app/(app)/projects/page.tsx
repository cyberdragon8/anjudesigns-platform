import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import { listProjects } from "@/lib/projects/queries";
import { stageLabel } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const ctx = await requirePermission("projects.manage");
  const rows = await listProjects(ctx.studio.id);

  return (
    <>
      <PageHeader title="Projects" intro="Every job your studio is working on, newest activity first." route="/projects">
        <Link href="/projects/new" className="bg-primary px-4 py-2 text-primary-foreground">
          New Project
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <div className="rise border border-border bg-card p-8">
          <h2 className="text-2xl">Start Your First Project</h2>
          <p className="mt-2 max-w-xl text-muted-foreground">Upload a client proposal or specification and the details are drafted for you, or enter them yourself.</p>
          <Link href="/projects/new" className="mt-6 inline-block bg-primary px-5 py-2.5 text-primary-foreground">
            New Project
          </Link>
        </div>
      ) : (
        <div className="rise overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-foreground text-sm">
                <th scope="col" className="py-2 pr-4 font-semibold">Project</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Client</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Stage</th>
                <th scope="col" className="py-2 pr-4 text-right font-semibold">Budget</th>
                <th scope="col" className="py-2 text-right font-semibold">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ project, clientName }) => (
                <tr key={project.id}>
                  <td className="py-3.5 pr-4">
                    <Link href={`/projects/${project.id}`} className="font-medium underline-offset-4 hover:underline">
                      {project.name}
                    </Link>
                  </td>
                  <td className="py-3.5 pr-4 text-muted-foreground">{clientName ?? "No client yet"}</td>
                  <td className="py-3.5 pr-4">{stageLabel(project.stage)}</td>
                  <td className="py-3.5 pr-4 text-right">{formatMoney(project.budgetCents)}</td>
                  <td className="py-3.5 text-right text-muted-foreground">{formatTimestamp(project.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
