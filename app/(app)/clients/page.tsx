import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { listClientsWithCounts } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage() {
  const ctx = await requirePermission("projects.manage");
  const rows = await listClientsWithCounts(ctx.studio.id);

  return (
    <>
      <PageHeader title="Clients" intro="Everyone your studio works for." route="/clients">
        <Link href="/clients/new" className="bg-primary px-4 py-2 text-primary-foreground">
          Add Client
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">No clients yet. Add one here, or let a project import create one for you.</p>
      ) : (
        <ul className="rise divide-y divide-border border-y border-border">
          {rows.map(({ client, projectCount }) => (
            <li key={client.id}>
              <Link href={`/clients/${client.id}`} className="group flex flex-wrap items-baseline justify-between gap-4 py-4">
                <span>
                  <span className="font-medium group-hover:underline group-hover:underline-offset-4">{client.name}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{[client.email, client.phone].filter(Boolean).join(", ") || "No contact details yet"}</span>
                </span>
                <span className="text-sm text-muted-foreground">{projectCount === 1 ? "1 project" : `${projectCount} projects`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
