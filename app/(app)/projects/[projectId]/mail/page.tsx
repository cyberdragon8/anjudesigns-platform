import type { Metadata } from "next";
import Link from "next/link";
import { CopyValue } from "@/components/mail/copy-button";
import { MailWorkspace, type MailParams } from "@/components/mail/mail-workspace";
import { ProjectCode } from "@/components/mail/project-code";
import { LinkTrade, TradeForm, UnlinkTrade } from "@/components/mail/trade-forms";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { projectAddress } from "@/lib/mail/address";
import { listTrades, projectRecipients, tradeProjects } from "@/lib/mail/queries";
import { addressBook, ensureProjectCode, getMailSettings } from "@/lib/mail/settings";
import { loadProject } from "@/lib/projects/load";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Project Mail" };

const chip = "inline-flex h-10 items-center gap-1.5 rounded-full bg-card px-4 text-sm ring-1 ring-foreground/10 transition-colors hover:ring-foreground/30 pointer-coarse:h-11";

export default async function ProjectMailPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<MailParams> }) {
  const { ctx, project } = await loadProject(params);
  const [query, code, settings] = await Promise.all([searchParams, ensureProjectCode(ctx.studio.id, project.id), getMailSettings(ctx.studio.id)]);
  const [recipients, trades] = await Promise.all([projectRecipients(ctx.studio.id, project.id), listTrades(ctx.studio.id)]);
  const links = await tradeProjects(ctx.studio.id, trades.map((t) => t.id));
  const onProject = new Set(links.filter((l) => l.projectId === project.id).map((l) => l.contactId));
  const book = addressBook(ctx.studio, settings);
  const logAddress = book && code ? projectAddress(book, code) : null;
  const base = `/projects/${project.id}/mail`;
  const compose = (to: string) => `${base}?compose=new&to=${encodeURIComponent(to)}`;
  const people = [
    ...recipients.client.map((c) => ({ key: `c-${c.email}`, label: `Email ${c.name.split(",")[0]}`, to: `${c.name} <${c.email}>`, tone: "Client" })),
    ...recipients.suppliers.map((s) => ({ key: `s-${s.email}`, label: `Email ${s.name}`, to: `${s.name.split(",")[0]} <${s.email}>`, tone: "Supplier" })),
    ...recipients.trades.map((t) => ({ key: `t-${t.email}`, label: `Email ${t.name}`, to: `${t.name.split(",")[0]} <${t.email}>`, tone: "Trade" })),
  ].slice(0, 12);

  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Mail" }]} />
      <PageHeader title="Project Mail" eyebrow={code ?? undefined} intro={`Every email about ${project.name}, with the client, suppliers and trades. Each one carries the code ${code ?? ""} so replies find their way back here.`} route="/projects/[projectId]/mail" />

      <div className="rise -mt-4 mb-8 grid gap-4">
        {people.length ? (
          <div className="flex flex-wrap items-center gap-2" aria-label="Start an email to">
            {people.map((p) => (
              <Link key={p.key} href={compose(p.to)} className={chip}>
                {p.label}
                <span className="text-xs text-muted-foreground">{p.tone}</span>
              </Link>
            ))}
          </div>
        ) : null}
        {logAddress ? (
          <div className="grid gap-2 rounded-2xl bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] sm:items-center sm:p-5">
            <div>
              <p className="flex items-center gap-2 font-medium">
                Log Mail From Outlook or Gmail <ProjectCode code={code} />
              </p>
              <p className="text-sm text-muted-foreground">Blind copy or forward an email to this address and it is filed here.</p>
            </div>
            <CopyValue value={logAddress} label="project mail address" />
          </div>
        ) : null}
      </div>

      <p className="rise -mt-2 mb-6 text-sm text-muted-foreground">
        Reminders, signing requests and other emails the platform sends about this project are listed with their delivery in the{" "}
        <Link href={`${base}/log`} className="text-foreground underline underline-offset-4">
          Project Email Log
        </Link>
        .
      </p>

      <MailWorkspace ctx={ctx} basePath={base} params={query} fixedProjectId={project.id} newEmailTo={recipients.client[0] ? `${recipients.client[0].name} <${recipients.client[0].email}>` : undefined} />

      <Panel className="rise mt-12" title="Trades on This Project" description="Their emails file here on their own, and they are suggested when you write about this project.">
        <div className="grid gap-6">
          {trades.filter((t) => onProject.has(t.id)).length ? (
            <PanelList label="Trades on this project" className="-mx-6 border-y border-border/70 sm:-mx-8">
              {trades
                .filter((t) => onProject.has(t.id))
                .map((t) => (
                  <PanelRow key={t.id}>
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="font-medium">{t.name}</span>
                      {t.company ? <span className="text-muted-foreground">{t.company}</span> : null}
                      <Pill tone="olive">{t.tradeType}</Pill>
                      {t.bouncedAt ? <Pill tone="warn">Email Bounced</Pill> : null}
                    </span>
                    <span className="flex items-center gap-4">
                      {t.email ? (
                        <Link href={compose(`${t.name} <${t.email}>`)} className="text-sm underline underline-offset-4 pointer-coarse:min-h-11 pointer-coarse:inline-flex pointer-coarse:items-center">
                          Email {t.name.split(" ")[0]}
                        </Link>
                      ) : null}
                      <UnlinkTrade contactId={t.id} projectId={project.id} name={t.name} />
                    </span>
                  </PanelRow>
                ))}
            </PanelList>
          ) : null}
          <LinkTrade projectId={project.id} trades={trades.filter((t) => !onProject.has(t.id)).map((t) => ({ id: t.id, label: [t.name, t.company, t.tradeType].filter(Boolean).join(", ") }))} />
          <details className="rounded-2xl border border-dashed border-foreground/15 p-4 sm:p-5">
            <summary className="cursor-pointer text-sm font-medium pointer-coarse:min-h-11">Add a New Trade Contact to This Project</summary>
            <div className="mt-4">
              <TradeForm projectId={project.id} />
            </div>
          </details>
        </div>
      </Panel>
    </>
  );
}
