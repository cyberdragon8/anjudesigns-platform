import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ClientList } from "@/components/clients/client-list";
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
        <Link href="/clients/new" className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85 pointer-coarse:h-11">
          <Plus aria-hidden className="size-4" />
          Add Client
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <Panel className="rise">
          <p className="text-muted-foreground">No clients yet. Add one here, or let a project import create one for you.</p>
        </Panel>
      ) : (
        <ClientList rows={rows.map(({ client, projectCount }) => ({ id: client.id, name: client.name, email: client.email, phone: client.phone, projectCount: Number(projectCount) }))} />
      )}
    </>
  );
}
