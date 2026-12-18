import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { ArrowUpRight, Box, Camera, FileText, Footprints, Images, LayoutGrid, Presentation, Receipt, Sofa, Sparkles, Truck } from "lucide-react";
import Link from "next/link";
import { HelpTip } from "@/components/help-tip";
import { ProjectFinishes } from "@/components/finishes/project-finishes";
import { ActivityTimeline } from "@/components/projects/activity-timeline";
import { budgetUse } from "@/components/projects/budget-bar";
import { ImportPanel } from "@/components/projects/import-panel";
import { ProjectMessagesPanel } from "@/components/messages/project-messages-panel";
import { NextStepCard } from "@/components/projects/next-step-card";
import { RoomsManager } from "@/components/projects/rooms-manager";
import { StageSelect } from "@/components/projects/stage-select";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState, Panel, PanelList, PanelRow, Pill, Stat, StatGrid, ToolCard } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { roomSchemes } from "@/lib/db/schema";
import { formatDate, formatDimensions, formatFileSize, formatTimestamp } from "@/lib/format";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, formatPercent, moneyInputValue } from "@/lib/pricing/money";
import { againstBudget } from "@/lib/selection/figures";
import { loadProjectActivity } from "@/lib/projects/activity";
import { loadProjectFlow } from "@/lib/projects/flow";
import { loadProject } from "@/lib/projects/load";
import { nextStep } from "@/lib/projects/next-step";
import { listInspiration } from "@/lib/inspiration/queries";
import { listFinishes, listProjectFinishes } from "@/lib/finishes/queries";
import { getLatestProposal, listDocuments, listRooms } from "@/lib/projects/queries";
import { documentKinds, mmToMetres, stageLabel } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Project" };

const statusText = { extracting: "Being read", draft: "Draft ready to review", accepted: "Applied to project", failed: "Could not be read", stored: "Stored" };

function Lines({ text }: { text: string | null }) {
  if (!text) return <p className="text-muted-foreground">Not added yet</p>;
  return <p className="max-w-3xl whitespace-pre-line leading-relaxed">{text}</p>;
}

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project, client } = await loadProject(params);
  const showCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const [rooms, documents, proposal, inspiration, flow, activity] = await Promise.all([
    listRooms(ctx.studio.id, project.id),
    listDocuments(ctx.studio.id, project.id),
    getLatestProposal(ctx.studio.id, project.id),
    listInspiration(ctx.studio.id, project.id),
    loadProjectFlow(ctx.studio.id, project.id),
    loadProjectActivity(ctx.studio.id, project.id, { limit: 15, canSeeCosts: showCosts }),
  ]);
  const [projectFinishes, finishLibrary] = await Promise.all([listProjectFinishes(ctx.studio.id, project.id), listFinishes(ctx.studio.id)]);
  const budget = summariseBudget({ budgetCents: project.budgetCents, gstInclusive: project.gstInclusive, targetMarginBps: project.targetMarginBps, roomBudgets: rooms.map((r) => r.budgetCents) });

  const base = `/projects/${project.id}`;
  // Where each room is up to with its schemes: chosen, ready to choose, or still being proposed.
  const schemeRows = rooms.length ? await db.select({ roomId: roomSchemes.roomId, status: roomSchemes.status, name: roomSchemes.name }).from(roomSchemes).where(and(eq(roomSchemes.studioId, ctx.studio.id), eq(roomSchemes.projectId, project.id))) : [];
  const schemeState = new Map<string, { chosen: string | null; ready: number; proposing: boolean }>();
  for (const row of schemeRows) {
    const st = schemeState.get(row.roomId) ?? { chosen: null, ready: 0, proposing: false };
    if (row.status === "chosen") st.chosen = row.name;
    if (row.status === "ready") st.ready++;
    if (row.status === "proposing") st.proposing = true;
    schemeState.set(row.roomId, st);
  }
  const dates = project.startDate || project.targetDate ? `${formatDate(project.startDate)} to ${formatDate(project.targetDate)}` : "No dates set";
  const step = nextStep({ projectId: project.id, hasBudget: budget.hasBudget, inspirationCount: inspiration.length, canSeeCosts: showCosts, ...flow });
  // Selected spend per room, on the same GST basis as the room budgets.
  const spendByRoom = new Map(flow.schedule.rooms.map((r) => [r.id, againstBudget(r.totals.sellCents, project.gstInclusive)]));

  return (
    <>
      <Link href="/projects" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        All Projects
      </Link>
      <div className="mt-6">
        <PageHeader
          eyebrow={`${stageLabel(project.stage)} Stage`}
          title={project.name}
          intro={[client ? client.name : "No client yet", project.siteAddress].filter(Boolean).join(", ")}
          route="/projects/[projectId]"
        >
          <Link href={`${base}/edit`} className="inline-flex h-9 items-center rounded-full bg-foreground px-4 font-medium text-background transition-opacity hover:opacity-90">
            Edit Details
          </Link>
        </PageHeader>
      </div>

      <Panel className="rise -mt-4" bodyClassName="pt-6">
        <StageSelect key={project.stage} projectId={project.id} stage={project.stage} dates={dates} />
      </Panel>

      {step ? <NextStepCard step={step} /> : null}

      <section className="rise mt-12" style={{ animationDelay: "60ms" }}>
        <h2 className="mb-5 text-[2rem]">Budget</h2>
        {budget.hasBudget ? (
          <>
            <StatGrid className={showCosts ? "lg:grid-cols-3" : "lg:grid-cols-4"}>
              <Stat label="Client Budget Including GST" value={formatMoney(budget.incGst)} help={<HelpTip tip="project.budget" />} />
              <Stat label="Before GST" value={formatMoney(budget.exGst)} />
              <Stat label="Allocated to Rooms" value={formatMoney(budget.allocated)} help={<HelpTip tip="room.budget" />} />
              <Stat label={budget.overAllocated ? "Over Allocated By" : "Left to Allocate"} value={formatMoney(Math.abs(budget.unallocated))} tone={budget.overAllocated ? "warn" : undefined} />
              {showCosts ? (
                <>
                  <Stat label={`Target Margin (${formatPercent(project.targetMarginBps)})`} value={formatMoney(budget.targetMargin)} help={<HelpTip tip="project.margin" />} />
                  <Stat label="Most to Spend With Suppliers" value={formatMoney(budget.maxTradeSpend)} help={<HelpTip tip="project.tradeSpend" />} />
                </>
              ) : null}
            </StatGrid>
            {budget.overAllocated ? (
              <p role="alert" className="mt-3 text-sm font-medium text-destructive">
                Room budgets add up to more than the project budget. Reduce a room or raise the budget.
              </p>
            ) : null}
          </>
        ) : (
          <EmptyState title="No budget yet" action={<Link href={`${base}/edit`} className="underline underline-offset-4">Add the client budget</Link>}>
            Add the budget to see GST, margin and how it splits across rooms.
          </EmptyState>
        )}
      </section>

      <section className="mt-14">
        <h2 className="mb-5 text-[2rem]">Workspace</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <ToolCard href={`${base}/inspiration`} icon={Images} title="Inspiration" tone="plum" description={inspiration.length === 0 ? "No inspiration yet. Collect images, links and Pinterest boards." : `${inspiration.length} ${inspiration.length === 1 ? "image" : "images"} collected, read for style, palette and materials.`} meta={inspiration.length ? "Open Inspiration" : "Add Inspiration"} />
          <ToolCard href={`${base}/visits`} icon={Footprints} title="Site Visit" tone="olive" description="At the client's home, capture photos, voice notes and measurements. AI drafts the brief and rooms." meta="Start a Site Visit" />
          {rooms.length ? <ToolCard href={`${base}/schedule`} icon={Sofa} title="Selections" tone="sage" description="Furniture and finishes for each room, with budget and margin as you go." meta="Open Selections" /> : null}
          <ToolCard href={`${base}/plans`} icon={Box} title="Floor Plans" tone="slate" description="Upload a plan to have it redrawn, then walk the space in 3D." meta="Open Floor Plans" />
          <ToolCard href={`${base}/renders`} icon={Camera} title="Renders" tone="ochre" description="Photoreal pictures of each room showing only its chosen products." meta="Open Renders" />
          <ToolCard href={`${base}/presentations`} icon={Presentation} title="Presentations" tone="plum" description="Show clients the moodboard, renders and selections, and collect approvals." meta="Open Presentations" />
          {showCosts ? <ToolCard href={`${base}/orders`} icon={Truck} title="Ordering" tone="clay" description="Check stock with suppliers, send purchase orders and track delivery." meta="Open Ordering" /> : null}
          {showCosts ? <ToolCard href={`${base}/money`} icon={Receipt} title="Invoices and Bills" tone="olive" description="Invoice the client, record supplier bills and see what has been paid." meta="Open Invoices and Bills" /> : null}
          <ToolCard href={`${base}/proposal`} icon={FileText} title="Proposal" tone="slate" description={proposal ? `${proposal.content.title}, last saved ${formatTimestamp(proposal.updatedAt)}.` : "No proposal yet. Draft one from a short brief and export it as a PDF."} meta={proposal ? "Open Proposal" : "Write a Proposal"} />
          {inspiration.length ? <ToolCard href={`${base}/moodboard`} icon={LayoutGrid} title="Moodboard" tone="ochre" description="The inspiration laid out as one board to share in presentations." meta="View Moodboard" /> : null}
        </div>
      </section>

      <Panel
        className="mt-14"
        eyebrow="AI Sourcing"
        title="Room Schemes"
        description={rooms.length ? "Have the AI furnish each room three ways from your suppliers' products, drawn from the inspiration, then choose one." : "Add rooms first, then have the AI propose schemes for each one."}
        action={<Sparkles aria-hidden className="size-5 text-brand" strokeWidth={1.6} />}
        actionClassName="max-lg:hidden"
      >
        {rooms.length ? (
          <ul aria-label="Room schemes" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rooms.map((r) => {
              const st = schemeState.get(r.id);
              const status = st?.chosen ? { text: `Chosen: ${st.chosen}`, tone: "sage" as const } : st?.proposing ? { text: "Proposing now", tone: "plum" as const } : st?.ready ? { text: `${st.ready} ready to choose`, tone: "ochre" as const } : { text: "Not started", tone: "neutral" as const };
              return (
                <li key={r.id}>
                  <Link href={`${base}/rooms/${r.id}/schemes`} className="group flex h-full items-center justify-between gap-3 rounded-xl bg-background/60 px-4 py-3 ring-1 ring-foreground/[0.07] transition-all hover:bg-card hover:shadow-[var(--shadow-soft)] hover:ring-foreground/15">
                    <span className="min-w-0">
                      <span className="block truncate text-[14.5px] font-medium">{r.name}</span>
                      <span className="mt-1 block">
                        <Pill tone={status.tone}>{status.text}</Pill>
                      </span>
                    </span>
                    <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
      </Panel>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <Panel id="rooms" title="Rooms" description={rooms.length ? `${rooms.length} ${rooms.length === 1 ? "room" : "rooms"} in this project.` : undefined} flush={rooms.length > 0}>
          <div className={rooms.length ? "px-6 pb-6 sm:px-8" : ""}>
            <RoomsManager
              projectId={project.id}
              rooms={rooms.map((r) => ({
                id: r.id,
                name: r.name,
                type: r.type,
                dimensions: formatDimensions(r.lengthMm, r.widthMm, r.heightMm),
                budget: r.budgetCents == null ? "No budget" : formatMoney(r.budgetCents),
                notes: r.notes,
                values: { name: r.name, type: r.type ?? "", length: mmToMetres(r.lengthMm), width: mmToMetres(r.widthMm), height: mmToMetres(r.heightMm), budget: moneyInputValue(r.budgetCents), notes: r.notes ?? "" },
                spend: r.budgetCents != null || spendByRoom.get(r.id) ? budgetUse(spendByRoom.get(r.id) ?? 0, r.budgetCents) : null,
              }))}
            />
          </div>
        </Panel>

        <Panel title="Brief">
          <div className="grid gap-6">
            <div>
              <h3 className="eyebrow mb-2 font-sans">Design Brief</h3>
              <Lines text={project.brief} />
            </div>
            <div>
              <h3 className="eyebrow mb-2 font-sans">Scope of Work</h3>
              <Lines text={project.scope} />
            </div>
            <div>
              <h3 className="eyebrow mb-2 font-sans">Constraints and Must Haves</h3>
              <Lines text={project.constraints} />
            </div>
          </div>
        </Panel>
      </div>

      <Panel
        id="finishes"
        className="mt-6"
        title="Finishes"
        description={projectFinishes.length ? `${projectFinishes.length} ${projectFinishes.length === 1 ? "finish" : "finishes"} chosen, ${projectFinishes.filter((f) => f.status === "approved").length} approved.` : "Paints, tiles, floors and fabrics for each room, from your finish library."}
        action={
          <Link href="/finishes" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 pointer-fine:min-h-0">
            Open Library
          </Link>
        }
      >
        <ProjectFinishes projectId={project.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} items={projectFinishes} library={finishLibrary.map((f) => ({ id: f.id, kind: f.kind, name: f.name, brand: f.brand, code: f.code }))} />
      </Panel>

      <Panel className="mt-6" title="Documents" description="Proposals, specifications and plans read into this project." flush={documents.length > 0}>
        {documents.length > 0 ? (
          <PanelList>
            {documents.map((doc) => (
              <PanelRow key={doc.id}>
                <span className="min-w-0">
                  <Link href={`${base}/documents/${doc.id}`} className="font-medium underline-offset-4 hover:underline">
                    {doc.filename}
                  </Link>
                  <span className="block text-sm text-muted-foreground">
                    {documentKinds.find((k) => k.value === doc.kind)?.label ?? doc.kind}
                    {doc.sizeBytes && doc.filename !== "Pasted Text" ? `, ${formatFileSize(doc.sizeBytes)}` : ""}, {formatTimestamp(doc.createdAt)}
                  </span>
                </span>
                <Pill tone={doc.status === "failed" ? "warn" : doc.status === "draft" ? "brand" : "neutral"}>{statusText[doc.status]}</Pill>
              </PanelRow>
            ))}
          </PanelList>
        ) : null}
        <details className={documents.length > 0 ? "border-t border-border/70 px-6 py-5 sm:px-8" : ""}>
          <summary className="cursor-pointer font-medium underline underline-offset-4">Import a Proposal or Specification</summary>
          <div className="mt-6">
            <ImportPanel projectId={project.id} />
          </div>
        </details>
      </Panel>

      <ProjectMessagesPanel studioId={ctx.studio.id} projectId={project.id} className="mt-6" />

      <Panel
        id="activity"
        className="mt-6"
        title="Activity"
        description="What has happened on this project, newest first."
        action={
          activity.more ? (
            <Link href={`${base}/activity`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 pointer-fine:min-h-0">
              Show All
            </Link>
          ) : undefined
        }
      >
        <ActivityTimeline items={activity.items} />
      </Panel>
    </>
  );
}
