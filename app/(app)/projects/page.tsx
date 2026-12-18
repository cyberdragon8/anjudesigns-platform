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
          {/* On a phone each row becomes a stacked card: the name across the top, the details under it. */}
          <table className="w-full text-left text-[15px] max-sm:block">
            <thead className="max-sm:sr-only">
              <tr className="border-b border-foreground text-sm">
                <th scope="col" className="py-2 pr-4 font-semibold">Project</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Client</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Stage</th>
                <th scope="col" className="py-2 pr-4 text-right font-semibold">Budget</th>
                <th scope="col" className="py-2 text-right font-semibold">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border max-sm:block max-sm:border-t max-sm:border-foreground">
              {rows.map(({ project, clientName }) => (
                <tr key={project.id} className="max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-4 max-sm:gap-y-1 max-sm:py-4">
                  <td className="py-3.5 pr-4 max-sm:col-span-2 max-sm:p-0">
                    <Link href={`/projects/${project.id}`} className="font-medium underline-offset-4 hover:underline max-sm:inline-flex max-sm:min-h-11 max-sm:items-center max-sm:font-heading max-sm:text-[1.45rem] max-sm:leading-tight max-sm:font-normal">
                      {project.name}
                    </Link>
                  </td>
                  <td className="py-3.5 pr-4 text-muted-foreground max-sm:col-span-2 max-sm:p-0">{clientName ?? "No client yet"}</td>
                  <td className="py-3.5 pr-4 max-sm:p-0 max-sm:pt-2">{stageLabel(project.stage)}</td>
                  <td className="py-3.5 pr-4 text-right max-sm:p-0 max-sm:pt-2">{formatMoney(project.budgetCents)}</td>
                  <td className="py-3.5 text-right text-muted-foreground max-sm:col-span-2 max-sm:p-0 max-sm:text-left max-sm:text-sm">{formatTimestamp(project.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
