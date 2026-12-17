import type { Metadata } from "next";
import Link from "next/link";
import { HelpTip } from "@/components/help-tip";
import { ImportPanel } from "@/components/projects/import-panel";
import { RoomsManager } from "@/components/projects/rooms-manager";
import { StageSelect } from "@/components/projects/stage-select";
import { PageHeader } from "@/components/shell/page-header";
import { can } from "@/lib/auth/permissions";
import { formatDate, formatDimensions, formatFileSize, formatTimestamp } from "@/lib/format";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, formatPercent, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { listInspiration } from "@/lib/inspiration/queries";
import { getLatestProposal, listDocuments, listRooms } from "@/lib/projects/queries";
import { documentKinds, mmToMetres } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Project" };

const statusText = { extracting: "Being read", draft: "Draft ready to review", accepted: "Applied to project", failed: "Could not be read", stored: "Stored" };

function Lines({ text }: { text: string | null }) {
  if (!text) return <p className="text-muted-foreground">Not added yet</p>;
  return <p className="max-w-3xl whitespace-pre-line leading-relaxed">{text}</p>;
}

function Figure({ label, value, tip, warn }: { label: string; value: string; tip?: Parameters<typeof HelpTip>[0]["tip"]; warn?: boolean }) {
  return (
    <div className="bg-card p-5">
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {label} {tip ? <HelpTip tip={tip} /> : null}
      </dt>
      <dd className={`mt-1 font-heading text-[28px] leading-tight ${warn ? "text-destructive" : ""}`}>{value}</dd>
    </div>
  );
}

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project, client } = await loadProject(params);
  const [rooms, documents, proposal, inspiration] = await Promise.all([
    listRooms(ctx.studio.id, project.id),
    listDocuments(ctx.studio.id, project.id),
    getLatestProposal(ctx.studio.id, project.id),
    listInspiration(ctx.studio.id, project.id),
  ]);
  const showCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const budget = summariseBudget({ budgetCents: project.budgetCents, gstInclusive: project.gstInclusive, targetMarginBps: project.targetMarginBps, roomBudgets: rooms.map((r) => r.budgetCents) });

  return (
    <>
      <Link href="/projects" className="text-sm underline underline-offset-4">
        All Projects
      </Link>
      <div className="mt-6">
        <PageHeader
          title={project.name}
          intro={[client ? client.name : "No client yet", project.siteAddress].filter(Boolean).join(", ")}
          route="/projects/[projectId]"
        >
          <Link href={`/projects/${project.id}/edit`} className="underline underline-offset-4">
            Edit Details
          </Link>
        </PageHeader>
      </div>

      <div className="rise -mt-4 mb-10 flex flex-wrap items-center justify-between gap-4">
        <StageSelect projectId={project.id} stage={project.stage} />
        <p className="text-sm text-muted-foreground">
          {project.startDate || project.targetDate ? `${formatDate(project.startDate)} to ${formatDate(project.targetDate)}` : "No dates set"}
        </p>
      </div>

      <section className="rise">
        <h2 className="text-2xl">Budget</h2>
        {budget.hasBudget ? (
          <>
            <dl className={`mt-4 grid gap-px border border-border bg-border sm:grid-cols-2 ${showCosts ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
              <Figure label="Client Budget Including GST" value={formatMoney(budget.incGst)} tip="project.budget" />
              <Figure label="Before GST" value={formatMoney(budget.exGst)} />
              <Figure label="Allocated to Rooms" value={formatMoney(budget.allocated)} tip="room.budget" />
              <Figure label={budget.overAllocated ? "Over Allocated By" : "Left to Allocate"} value={formatMoney(Math.abs(budget.unallocated))} warn={budget.overAllocated} />
              {showCosts ? (
                <>
                  <Figure label={`Target Margin (${formatPercent(project.targetMarginBps)})`} value={formatMoney(budget.targetMargin)} tip="project.margin" />
                  <Figure label="Most to Spend With Suppliers" value={formatMoney(budget.maxTradeSpend)} tip="project.tradeSpend" />
                </>
              ) : null}
            </dl>
            {budget.overAllocated ? (
              <p role="alert" className="mt-3 text-sm font-medium text-destructive">
                Room budgets add up to more than the project budget. Reduce a room or raise the budget.
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-3 text-muted-foreground">
            No budget yet.{" "}
            <Link href={`/projects/${project.id}/edit`} className="text-foreground underline underline-offset-4">
              Add the client budget
            </Link>{" "}
            to see GST, margin and room allocation.
          </p>
        )}
      </section>

      <section className="mt-14 grid gap-6">
        <h2 className="text-2xl">Brief</h2>
        <div>
          <h3 className="mb-1 font-sans text-sm font-semibold tracking-normal">Design Brief</h3>
          <Lines text={project.brief} />
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="mb-1 font-sans text-sm font-semibold tracking-normal">Scope of Work</h3>
            <Lines text={project.scope} />
          </div>
          <div>
            <h3 className="mb-1 font-sans text-sm font-semibold tracking-normal">Constraints and Must Haves</h3>
            <Lines text={project.constraints} />
          </div>
        </div>
      </section>

      <section className="mt-14">
        <h2 className="mb-4 text-2xl">Rooms</h2>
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
          }))}
        />
      </section>

      <section className="mt-14">
        <h2 className="text-2xl">Inspiration</h2>
        <p className="mt-3">
          <span className="text-muted-foreground">{inspiration.length === 0 ? "No inspiration yet. " : inspiration.length === 1 ? "1 image collected. " : `${inspiration.length} images collected. `}</span>
          <Link href={`/projects/${project.id}/inspiration`} className="underline underline-offset-4">
            {inspiration.length ? "Open Inspiration" : "Add Inspiration"}
          </Link>
          {inspiration.length ? (
            <>
              <span className="text-muted-foreground"> or </span>
              <Link href={`/projects/${project.id}/moodboard`} className="underline underline-offset-4">
                View Moodboard
              </Link>
            </>
          ) : null}
        </p>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl">Room Schemes</h2>
        <p className="mt-3 text-muted-foreground">
          {rooms.length ? "Have the AI furnish each room three ways from your suppliers' products, drawn from the inspiration, then choose one." : "Add rooms first, then have the AI propose schemes for each one."}
        </p>
        {rooms.length ? (
          <ul aria-label="Room schemes" className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {rooms.map((r) => (
              <li key={r.id}>
                <Link href={`/projects/${project.id}/rooms/${r.id}/schemes`} className="underline underline-offset-4">
                  {r.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="mt-14">
        <h2 className="text-2xl">Selections</h2>
        <p className="mt-3">
          <span className="text-muted-foreground">{rooms.length ? "Choose furniture and finishes for each room and see budget and margin as you go. " : "Add rooms first, then choose products for each one. "}</span>
          {rooms.length ? (
            <Link href={`/projects/${project.id}/schedule`} className="underline underline-offset-4">
              Open Selections
            </Link>
          ) : null}
        </p>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl">Floor Plans</h2>
        <p className="mt-3">
          <span className="text-muted-foreground">Upload a plan to have it redrawn, then see the space in 3D. </span>
          <Link href={`/projects/${project.id}/plans`} className="underline underline-offset-4">
            Open Floor Plans
          </Link>
        </p>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl">Renders</h2>
        <p className="mt-3">
          <span className="text-muted-foreground">Photoreal pictures of each room showing only its chosen products. </span>
          <Link href={`/projects/${project.id}/renders`} className="underline underline-offset-4">
            Open Renders
          </Link>
        </p>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl">Presentations</h2>
        <p className="mt-3">
          <span className="text-muted-foreground">Show clients the moodboard, renders and selections, and collect approvals. </span>
          <Link href={`/projects/${project.id}/presentations`} className="underline underline-offset-4">
            Open Presentations
          </Link>
        </p>
      </section>

      {showCosts ? (
        <section className="mt-14">
          <h2 className="text-2xl">Ordering</h2>
          <p className="mt-3">
            <span className="text-muted-foreground">Check stock with suppliers, send purchase orders and track delivery. </span>
            <Link href={`/projects/${project.id}/orders`} className="underline underline-offset-4">
              Open Ordering
            </Link>
          </p>
          <p className="mt-2">
            <span className="text-muted-foreground">Invoice the client, record supplier bills and see what has been paid. </span>
            <Link href={`/projects/${project.id}/money`} className="underline underline-offset-4">
              Open Invoices and Bills
            </Link>
          </p>
        </section>
      ) : null}

      <section className="mt-14">
        <h2 className="text-2xl">Proposal</h2>
        <p className="mt-3">
          {proposal ? (
            <>
              <span className="font-medium">{proposal.content.title}</span>
              <span className="text-muted-foreground">, last saved {formatTimestamp(proposal.updatedAt)}. </span>
            </>
          ) : (
            <span className="text-muted-foreground">No proposal yet. </span>
          )}
          <Link href={`/projects/${project.id}/proposal`} className="underline underline-offset-4">
            {proposal ? "Open Proposal" : "Write a Proposal"}
          </Link>
        </p>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl">Documents</h2>
        {documents.length > 0 ? (
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-baseline justify-between gap-4 py-3">
                <span>
                  <Link href={`/projects/${project.id}/documents/${doc.id}`} className="font-medium underline-offset-4 hover:underline">
                    {doc.filename}
                  </Link>
                  <span className="text-sm text-muted-foreground">
                    , {documentKinds.find((k) => k.value === doc.kind)?.label ?? doc.kind}
                    {doc.sizeBytes && doc.filename !== "Pasted Text" ? `, ${formatFileSize(doc.sizeBytes)}` : ""}
                  </span>
                </span>
                <span className="text-sm text-muted-foreground">
                  {statusText[doc.status]}, {formatTimestamp(doc.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <details className="mt-6">
          <summary className="cursor-pointer font-medium underline underline-offset-4">Import a Proposal or Specification</summary>
          <div className="mt-6">
            <ImportPanel projectId={project.id} />
          </div>
        </details>
      </section>
    </>
  );
}
