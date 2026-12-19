import type { Metadata } from "next";
import { ClientForm } from "@/components/clients/client-form";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Add Client" };

export default async function NewClientPage() {
  await requirePermission("projects.manage");
  return (
    <>
      <PageHeader title="Add Client" route="/clients/new" />
      <Panel className="rise max-w-[60rem]">
        <ClientForm clientId={null} initial={{ name: "", email: "", phone: "", address: "", notes: "" }} />
      </Panel>
    </>
  );
}
