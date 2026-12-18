import { FileUp, Handshake, PencilLine, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ImportPanel } from "@/components/projects/import-panel";
import { ProjectForm } from "@/components/projects/project-form";
import { SignedLeadPicker } from "@/components/projects/signed-lead-picker";
import { PageHeader } from "@/components/shell/page-header";
import { WhatNext } from "@/components/shell/what-next";
import { EmptyState, Panel } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { signedLeadsWaiting } from "@/lib/leads/queries";
import { listClients } from "@/lib/projects/queries";
import { listTemplates } from "@/lib/tasks/templates-server";
import { proposalTypeLabels } from "@/lib/proposals/types";
import { accentSoft, type Accent } from "@/lib/ui/accents";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "New Project" };

type Path = "lead" | "document" | "scratch";

const flows: Record<Path | "all", { title: string; text: string }[]> = {
  lead: [
    { title: "Choose the Signed Lead", text: "Leads signed on paper, or whose setup did not finish, wait here." },
    { title: "Start the Project", text: "The client, project, rooms, budget and brief come from the lead and its agreement." },
    { title: "Deposit and Portal", text: "A draft deposit invoice is added and the client is invited to their portal, if you choose." },
    { title: "Into the Brief", text: "The project opens at the Brief stage, ready for the first meeting." },
  ],
  document: [
    { title: "Upload or Paste", text: "A proposal, specification or brief from the client." },
    { title: "AI Reads It", text: "The client, budget, dates, brief and rooms are drafted for you." },
    { title: "Check the Draft", text: "Nothing is saved to the project until you apply it." },
    { title: "Carry On", text: "Rooms, budget and brief are set. Add inspiration and selections next." },
  ],
  scratch: [
    { title: "Name the Project", text: "Only a name is needed. Add the client and budget if you know them." },
    { title: "Add the Rooms", text: "Each room can have its own size and budget." },
    { title: "Write the Brief", text: "Or import a document into the project later." },
    { title: "Carry On", text: "Inspiration, selections and presentations follow." },
  ],
  all: [
    { title: "Signed Lead", text: "Most projects start themselves when a lead signs their agreement online." },
    { title: "Document", text: "AI drafts the details from what the client sent. You check them before anything is saved." },
    { title: "Scratch", text: "Fill in the form. Only the project name is needed." },
    { title: "Then the Brief", text: "Every project opens at the Brief stage, with its rooms and budget ready." },
  ],
};

function PathCard({ href, icon: Icon, title, text, meta, accent, active }: { href: string; icon: LucideIcon; title: string; text: string; meta: string; accent: Accent; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "card-link group flex h-full flex-col rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 transition-shadow sm:p-6",
        active ? "ring-2 ring-foreground" : "ring-foreground/[0.06] hover:ring-foreground/20",
      )}
    >
      <span className={cn("flex size-11 items-center justify-center rounded-full", accentSoft[accent])}>
        <Icon aria-hidden className="size-5" strokeWidth={1.6} />
      </span>
      <span className="mt-4 font-heading text-[1.5rem] leading-tight">{title}</span>
      <span className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</span>
      <span className="mt-auto pt-4 text-sm font-medium">{meta}</span>
    </Link>
  );
}

export default async function NewProjectPage({ searchParams }: PageProps<"/projects/new">) {
  const [ctx, query] = await Promise.all([requirePermission("projects.manage"), searchParams]);
  // Templates are an extra on this page: a problem reading them never stops a project being created.
  const [clients, waiting, templates] = await Promise.all([listClients(ctx.studio.id), signedLeadsWaiting(ctx.studio.id), listTemplates(ctx.studio.id).catch(() => [])]);
  // Starting from a client's page picks that client.
  const preset = typeof query.client === "string" && clients.some((c) => c.id === query.client) ? query.client : "";
  // With no choice made, the document and the form are both shown, so either can be used straight away.
  const start: Path | null = query.start === "lead" || query.start === "document" || query.start === "scratch" ? query.start : null;
  const withClient = (path: Path) => `/projects/new?start=${path}${preset ? `&client=${preset}` : ""}`;

  const leadPanel = (
    <Panel className="rise" title="Start From a Signed Lead" description="A lead that has signed becomes a client and a project, with its rooms, budget and brief.">
      {waiting.length ? (
        <SignedLeadPicker
          leads={waiting.map(({ lead, agreement }) => ({
            id: lead.id,
            clientName: lead.clientName,
            siteAddress: lead.siteAddress,
            typeLabel: agreement ? proposalTypeLabels[agreement.type] : null,
            rooms: lead.rooms.length,
            feeCents: agreement?.content.fee.exGstCents ?? null,
            contact: lead.contactName || lead.clientName,
            hasEmail: Boolean(lead.email || agreement?.content.client.email),
            signed: formatTimestamp(agreement?.signedAt ?? lead.updatedAt),
          }))}
        />
      ) : (
        <EmptyState
          icon={Handshake}
          title="No Signed Leads Waiting"
          action={
            <Link href="/leads" className="inline-flex h-10 items-center rounded-full px-5 text-sm font-medium ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35 pointer-coarse:h-11">
              Go to Leads
            </Link>
          }
        >
          When a lead signs their agreement online, the project is set up by itself. A lead signed on paper shows here once you mark it as signed on its page.
        </EmptyState>
      )}
    </Panel>
  );

  return (
    <>
      <PageHeader title="New Project" intro="Choose how to start. Every way ends in the same place: a project with its client, rooms and budget, ready for the brief." route="/projects/new" />

      <nav aria-label="Ways to start" className="rise -mt-4 mb-8 grid gap-4 sm:grid-cols-3">
        <PathCard href={withClient("lead")} icon={Handshake} title="From a Signed Lead" text="Turn a signed agreement into the client and the project." meta={waiting.length ? `${waiting.length} waiting` : "None waiting"} accent="sage" active={start === "lead"} />
        <PathCard href={withClient("document")} icon={FileUp} title="From a Document" text="Upload or paste what the client sent. AI drafts the details." meta="PDF, Word or text" accent="plum" active={start === "document"} />
        <PathCard href={withClient("scratch")} icon={PencilLine} title="From Scratch" text="Enter the details yourself. Only a name is needed." meta="Takes a minute" accent="ochre" active={start === "scratch"} />
      </nav>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="grid min-w-0 gap-8">
          {start === "lead" ? leadPanel : null}
          {start === "document" || !start ? (
            <Panel className="rise" title="Start From a Document" description="Upload or paste a proposal, specification or brief. The details are drafted for you to check before anything is saved.">
              <ImportPanel projectId={null} />
            </Panel>
          ) : null}
          {start === "scratch" || !start ? (
            <section aria-label="Enter the details" className="rise" style={{ animationDelay: "80ms" }}>
              <h2 className="mb-5 text-[2rem]">{start ? "Enter the Details" : "Or Enter the Details Yourself"}</h2>
              <ProjectForm
                projectId={null}
                clients={clients.map((c) => ({ id: c.id, name: c.name }))}
                canEditMargin={can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_pricing_policy")}
                templates={templates.filter((t) => t.content.phases.some((p) => p.tasks.length)).map((t) => ({ id: t.id, name: t.name }))}
                initial={{ name: "", clientId: preset, newClientName: "", siteAddress: "", budget: "", gstInclusive: true, targetMargin: "25", sellPolicy: "retail", sellAdjust: "", startDate: "", targetDate: "", brief: "", scope: "", constraints: "" }}
              />
            </section>
          ) : null}
        </div>
        <div className="grid gap-5 lg:sticky lg:top-6">
          <WhatNext steps={flows[start ?? "all"]} title={start ? "What Happens Next" : "Three Ways to Start"} />
          {start ? (
            <Link href={preset ? `/projects/new?client=${preset}` : "/projects/new"} className="text-sm underline underline-offset-4">
              Show every way to start
            </Link>
          ) : waiting.length ? (
            <p className="rounded-2xl bg-sage/10 px-5 py-4 text-sm leading-relaxed ring-1 ring-sage/25">
              {waiting.length === 1 ? "A signed lead is" : `${waiting.length} signed leads are`} waiting to become a project.{" "}
              <Link href={withClient("lead")} className="font-medium underline underline-offset-4">
                Start from a signed lead
              </Link>
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
