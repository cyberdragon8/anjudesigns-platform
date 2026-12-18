import type { Metadata } from "next";
import { NewLeadForm } from "@/components/leads/lead-form";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { PageHeader } from "@/components/shell/page-header";
import { WhatNext } from "@/components/shell/what-next";
import { requirePermission } from "@/lib/auth/session";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "New Lead" };

export default async function NewLeadPage() {
  await requirePermission("projects.manage");
  return (
    <>
      <Breadcrumbs items={[{ label: "Leads", href: "/leads" }, { label: "New Lead" }]} />
      <PageHeader title="New Lead" intro="Someone has asked about working with you. Add what you know now. The proposal comes next." route="/leads/new" />
      <div className="rise grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <NewLeadForm />
        <WhatNext
          className="lg:sticky lg:top-6"
          steps={[
            { title: "Add the Lead", text: "Paste the enquiry, or type the details in." },
            { title: "Write the Proposal", text: "Choose Furniture and Styling, Interiors and Finishes or Full Interior Design. AI drafts the scope from your notes." },
            { title: "Send to Sign", text: "The client reads the agreement on any device and signs with their name." },
            { title: "It Becomes a Project", text: "On signing, the client, project, rooms, deposit invoice and portal access are set up for you." },
          ]}
        />
      </div>
    </>
  );
}
