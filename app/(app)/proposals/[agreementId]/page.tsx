import { ArrowUpRight, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AgreementBuilder } from "@/components/proposals/agreement-builder";
import { AgreementView } from "@/components/proposals/agreement-view";
import { AgreementRequests, NewVersionButton, type AgreementRequestRow } from "@/components/proposals/send-panel";
import { AutoRefresh } from "@/components/shell/auto-refresh";
import { Breadcrumbs, type Crumb } from "@/components/shell/breadcrumbs";
import { HelpLink } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { proposalState, proposalStateDetail, proposalStateLabels, proposalStateTones } from "@/lib/leads/pipeline";
import { nameForTitle } from "@/lib/metadata";
import { findAgreement, findLead, findProject, recordForTitle } from "@/lib/metadata/records";
import { formatMoney } from "@/lib/pricing/money";
import { suggestFee } from "@/lib/proposals/fees";
import { formFromContent } from "@/lib/proposals/form";
import { getProposalSettings, requestsForAgreements } from "@/lib/proposals/queries";
import { renderAgreement } from "@/lib/proposals/render";
import { expiryChoices } from "@/lib/proposals/settings";
import { proposalTypeLabels } from "@/lib/proposals/types";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

// Named for the lead it was written for, or the project when there is no lead, the same order the breadcrumbs use.
export async function generateMetadata({ params }: { params: Promise<{ agreementId: string }> }): Promise<Metadata> {
  const agreement = await recordForTitle("projects.manage", (await params).agreementId, findAgreement);
  if (!agreement) return { title: "Proposal" };
  const [lead, project] = await Promise.all([
    agreement.leadId ? recordForTitle("projects.manage", agreement.leadId, findLead) : null,
    agreement.projectId ? recordForTitle("projects.manage", agreement.projectId, findProject) : null,
  ]);
  const name = nameForTitle(lead?.clientName ?? project?.project.name, "");
  return { title: name ? `Proposal for ${name}` : "Proposal" };
}

const shortDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Brisbane" });
const outline = "inline-flex h-10 items-center gap-2 rounded-full bg-card px-5 text-sm font-medium ring-1 ring-foreground/12 transition-colors hover:ring-foreground/30 pointer-coarse:h-11";

export default async function ProposalPage({ params }: { params: Promise<{ agreementId: string }> }) {
  const ctx = await requirePermission("projects.manage");
  const { agreementId } = await params;
  const agreement = z.uuid().safeParse(agreementId).success ? await findAgreement(ctx.studio.id, agreementId) : null;
  if (!agreement) notFound();
  const [lead, project, settings, requestRows] = await Promise.all([
    agreement.leadId ? findLead(ctx.studio.id, agreement.leadId) : null,
    agreement.projectId ? findProject(ctx.studio.id, agreement.projectId) : null,
    getProposalSettings(ctx.studio.id),
    requestsForAgreements(ctx.studio.id, [agreement.id]),
  ]);
  const now = new Date();
  const latest = requestRows[0]?.request ?? null;
  const state = proposalState(agreement.status, latest, now);
  const signedRow = requestRows.find((r) => r.request.status === "signed" && r.signature);
  const label = `Version ${agreement.version}`;
  const crumbs: Crumb[] = lead
    ? [{ label: "Leads", href: "/leads" }, { label: lead.clientName, href: `/leads/${lead.id}` }, { label: `Proposal, ${label}` }]
    : project
      ? [{ label: "Projects", href: "/projects" }, { label: project.project.name, href: `/projects/${project.project.id}` }, { label: "Proposal", href: `/projects/${project.project.id}/proposal` }, { label: `Agreement, ${label}` }]
      : [{ label: "Leads", href: "/leads" }, { label: `Proposal, ${label}` }];

  const days = expiryChoices(settings.expiryDays);
  const requests: AgreementRequestRow[] = requestRows.map(({ request, signature }) => {
    const s = request.status === "cancelled" ? "cancelled" : proposalState(request.status === "sent" ? "sent" : request.status, request, now);
    return {
      id: request.id,
      recipient: request.recipientName,
      email: request.recipientEmail,
      state: s,
      label: s === "cancelled" ? "Cancelled" : proposalStateLabels[s],
      tone: s === "cancelled" ? "neutral" : proposalStateTones[s],
      detail: s === "cancelled" ? `Sent ${formatTimestamp(request.sentAt)}, cancelled${request.respondedAt ? ` ${formatTimestamp(request.respondedAt)}` : ""}` : s === "signed" && signature ? `Signed as ${signature.typedName} on ${formatTimestamp(signature.signedAt)}` : proposalStateDetail(s, request),
      note: request.status === "declined" ? request.declineReason : null,
      open: request.status === "sent",
    };
  });

  const editable = agreement.status === "draft";
  const snapshot = (signedRow ?? requestRows.find((r) => r.request.status === "sent" || r.request.status === "declined"))?.request.snapshot;
  const shown = snapshot?.kind === "agreement" && !editable ? snapshot : renderAgreement(agreement.content, agreement.type);
  const fee = editable ? suggestFee({ rules: settings.feeRules, type: agreement.type, roomCount: agreement.content.rooms.length, budgetCents: agreement.content.budget.cents }) : null;
  const signedProject = agreement.projectId && agreement.status === "signed" ? project : null;

  return (
    <>
      <Breadcrumbs items={crumbs} />
      {agreement.status === "sent" ? <AutoRefresh /> : null}
      <header className="rise mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <p className="eyebrow mb-3">
            {proposalTypeLabels[agreement.type]}, {label}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[2.5rem] leading-tight sm:text-5xl">{agreement.content.title || "Interior Design Agreement"}</h1>
            <Pill tone={proposalStateTones[state]}>{proposalStateLabels[state]}</Pill>
          </div>
          <p className="mt-3 text-muted-foreground">
            For {agreement.content.client.name || "a client not named yet"}
            {agreement.content.fee.exGstCents ? `, ${formatMoney(agreement.content.fee.exGstCents)} + GST` : ""}. Last saved {formatTimestamp(agreement.updatedAt)}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <a href={`/api/agreements/${agreement.id}/pdf`} className={outline}>
            <Download aria-hidden className="size-4" />
            {signedRow ? "Download Signed PDF" : "Download PDF"}
          </a>
          <HelpLink route="/proposals/[agreementId]" />
        </div>
      </header>

      {editable ? (
        <div className="rise">
          {requests.length ? (
            <Panel className="mb-6" title="Earlier Signing Requests" flush>
              <AgreementRequests rows={requests} days={days} defaultDays={String(settings.expiryDays)} />
            </Panel>
          ) : null}
          <AgreementBuilder
            key={`${agreement.id}-${agreement.updatedAt.getTime()}`}
            agreementId={agreement.id}
            initial={formFromContent(agreement.content, agreement.type)}
            base={agreement.content}
            types={settings.types}
            suggestedFee={fee ? { cents: fee.cents, basis: agreement.feeBasis && fee.cents === agreement.content.fee.exGstCents ? agreement.feeBasis : fee.basis } : null}
            send={{ defaults: { name: agreement.content.client.attention || agreement.content.client.name, email: agreement.content.client.email, days: String(settings.expiryDays) }, days }}
            canDelete={requests.length === 0}
          />
        </div>
      ) : (
        <div className="rise grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="min-w-0 rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-10">
            <AgreementView
              document={shown}
              signed={signedRow?.signature ? { typedName: signedRow.signature.typedName, dateText: shortDate.format(signedRow.signature.signedAt), drawnSignature: signedRow.signature.drawnSignature } : null}
            />
          </div>
          <div className="grid min-w-0 gap-6 xl:sticky xl:top-6">
            {signedProject ? (
              <Panel title="Signed and Set Up" description="Everything the signature set in motion.">
                <ul className="grid gap-2.5 text-[15px]">
                  <li>
                    Project:{" "}
                    <Link href={`/projects/${signedProject.project.id}`} className="font-medium underline underline-offset-4">
                      {signedProject.project.name}
                    </Link>
                  </li>
                  {signedProject.client ? (
                    <li>
                      Client:{" "}
                      <Link href={`/clients/${signedProject.client.id}`} className="font-medium underline underline-offset-4">
                        {signedProject.client.name}
                      </Link>
                    </li>
                  ) : null}
                  {agreement.content.depositInvoice ? (
                    <li>
                      Deposit invoice:{" "}
                      <Link href={`/projects/${signedProject.project.id}/money`} className="font-medium underline underline-offset-4">
                        a draft on the project&apos;s money page
                      </Link>
                    </li>
                  ) : null}
                  <li>The signed agreement is kept with the project&apos;s documents.</li>
                </ul>
                <div className="mt-5">
                  <Link href={`/projects/${signedProject.project.id}`} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground pointer-coarse:h-11">
                    Open the Project
                    <ArrowUpRight aria-hidden className="size-4" />
                  </Link>
                </div>
              </Panel>
            ) : null}
            <Panel
              title="Signature"
              description={
                agreement.status === "sent"
                  ? "Out for signature. The proposal is locked until it is signed, declined or the request is cancelled."
                  : agreement.status === "declined"
                    ? "Declined. Write a new version with the changes and send that."
                    : agreement.status === "signed"
                      ? "Signed. To change the work now, write a proposal on the project."
                      : undefined
              }
              flush={requests.length > 0}
            >
              {requests.length ? <AgreementRequests rows={requests} days={days} defaultDays={String(settings.expiryDays)} /> : null}
            </Panel>
            {agreement.status === "declined" ? (
              <Panel title="Next Step">
                <NewVersionButton agreementId={agreement.id} />
              </Panel>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
