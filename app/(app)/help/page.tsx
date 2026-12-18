import type { Metadata } from "next";
import Link from "next/link";
import { Flow, type FlowStep } from "@/components/help/flow";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { articlesFor } from "@/content/help/registry";
import { requireContext } from "@/lib/auth/session";
import { HelpSearch } from "./help-search";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Help Centre" };

// The main journey of a project, each step opening the guide for it.
const journey: FlowStep[] = [
  { title: "Brief and Budget", text: "Rooms, budget and what the client wants.", icon: "clipboard-list", href: "/help/projects" },
  { title: "Inspiration", text: "Images, Pinterest boards and a style profile.", icon: "images", href: "/help/inspiration" },
  { title: "Room Schemes", text: "AI furnishes each room three ways from real supplier products.", icon: "sparkles", href: "/help/room-schemes" },
  { title: "Selections", text: "Fine tune every piece against the budget.", icon: "sofa", href: "/help/selections" },
  { title: "Renders", text: "Photoreal pictures of each room.", icon: "camera", href: "/help/renders" },
  { title: "Presentation", text: "Show the client the design.", icon: "presentation", href: "/help/presentations" },
  { title: "Client Approvals", text: "The client approves or asks for changes.", icon: "thumbs-up", href: "/help/viewing-a-presentation" },
  { title: "Ordering", text: "Stock checks and purchase orders.", icon: "truck", href: "/help/ordering" },
  { title: "Invoices and Bills", text: "Invoice the client and pay suppliers.", icon: "receipt", href: "/help/invoices-and-bills" },
];

export default async function HelpPage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader title="Help Centre" intro="Guides for every part of Studio Anju. Look for the question mark beside any field for a quick tip." route="/help-index">
        <Link href="/help/support" className="inline-flex h-10 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85">
          Contact Support
        </Link>
      </PageHeader>
      {ctx.role === "client" ? null : (
        <Panel className="rise mb-12" eyebrow="Start Here" title="How a Project Flows" description="Every project moves from brief to paid invoices. Open any step for its guide.">
          <Flow label="How a project flows" steps={journey} className="mt-1" />
        </Panel>
      )}
      <HelpSearch articles={articlesFor(ctx.role)} />
    </>
  );
}
