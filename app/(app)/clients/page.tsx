import { ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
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
        <Link href="/clients/new" className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85">
          <Plus aria-hidden className="size-4" />
          Add Client
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <Panel className="rise">
          <p className="text-muted-foreground">No clients yet. Add one here, or let a project import create one for you.</p>
        </Panel>
      ) : (
        <Panel flush className="rise overflow-hidden" bodyClassName="border-t-0">
          <ul className="divide-y divide-border/70">
            {rows.map(({ client, projectCount }) => (
              <li key={client.id}>
                <Link href={`/clients/${client.id}`} className="group flex items-center gap-4 px-6 py-4 transition-colors hover:bg-background/60 sm:px-8 sm:py-5">
                  <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand/10 font-heading text-lg text-brand">
                    {initials(client.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-xl leading-tight group-hover:underline group-hover:underline-offset-4">{client.name}</span>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">{[client.email, client.phone].filter(Boolean).join(", ") || "No contact details yet"}</span>
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">{projectCount === 1 ? "1 project" : `${projectCount} projects`}</span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    // "and" and "&" join two names, as in a couple, so they are not initials.
    .filter((part) => part && !["and", "&"].includes(part.toLowerCase()))
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
