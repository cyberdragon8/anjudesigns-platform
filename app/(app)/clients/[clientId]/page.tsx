import { and, desc, eq, inArray, max, notInArray } from "drizzle-orm";
import { ArrowLeft, Mail, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ClientForm } from "@/components/clients/client-form";
import { ProjectCard } from "@/components/projects/project-card";
import { HelpLink } from "@/components/shell/page-header";
import { EmptyState, Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { invoices, projectMembers, sessions, users } from "@/lib/db/schema";
import { formatDate, formatTimestamp } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import { projectCovers } from "@/lib/projects/covers";
import { getClient, listProjects } from "@/lib/projects/queries";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Client" };

export default async function ClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const ctx = await requirePermission("projects.manage");
  const { clientId } = await params;
  const client = z.uuid().safeParse(clientId).success ? await getClient(ctx.studio.id, clientId) : null;
  if (!client) notFound();
  const showMoney = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const projects = (await listProjects(ctx.studio.id)).filter((p) => p.project.clientId === client.id);
  const ids = projects.map((p) => p.project.id);

  const [covers, billed, people] = await Promise.all([
    projectCovers(ctx.studio.id, ids),
    ids.length
      ? db
          .select({ total: invoices.totalCents, paid: invoices.amountPaidCents })
          .from(invoices)
          .where(and(eq(invoices.studioId, ctx.studio.id), inArray(invoices.projectId, ids), notInArray(invoices.status, ["draft", "voided"])))
      : [],
    ids.length
      ? db
          .select({ userId: users.id, name: users.name, email: users.email, projectId: projectMembers.projectId, lastSeen: max(sessions.updatedAt) })
          .from(projectMembers)
          .innerJoin(users, eq(projectMembers.userId, users.id))
          .leftJoin(sessions, eq(sessions.userId, users.id))
          .where(and(eq(projectMembers.studioId, ctx.studio.id), inArray(projectMembers.projectId, ids)))
          .groupBy(users.id, users.name, users.email, projectMembers.projectId)
          .orderBy(desc(max(sessions.updatedAt)))
      : [],
  ]);

  const active = projects.filter((p) => p.project.stage !== "complete").length;
  const budget = projects.reduce((sum, p) => sum + (p.project.budgetCents ?? 0), 0);
  const invoiced = billed.reduce((sum, i) => sum + i.total, 0);
  const paid = billed.reduce((sum, i) => sum + i.paid, 0);
  const portal = [...new Map(people.map((p) => [p.userId, p])).values()];
  const initials = client.name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w) && !["and", "&"].includes(w.toLowerCase()))
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const facts: { label: string; value: string; tone?: "warn" }[] = [
    { label: "Projects", value: `${projects.length}${active ? `, ${active} active` : ""}` },
    { label: "Total Budget", value: budget ? formatMoney(budget) : "Not set" },
    ...(showMoney
      ? [
          { label: "Invoiced", value: formatMoney(invoiced) },
          { label: "Paid", value: formatMoney(paid) },
          { label: "Owing", value: formatMoney(Math.max(0, invoiced - paid)), tone: invoiced - paid > 0 ? ("warn" as const) : undefined },
        ]
      : []),
    { label: "Portal Access", value: portal.length ? `${portal.length} ${portal.length === 1 ? "person" : "people"}` : "Not invited" },
  ];

  return (
    <>
      <Link href="/clients" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" />
        All Clients
      </Link>

      <header className="rise mt-5 rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-plum/12 font-heading text-2xl text-plum">
              {initials || client.name.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <h1 className="text-4xl leading-tight">{client.name}</h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {client.email ? (
                  <a href={`mailto:${client.email}`} className="inline-flex items-center gap-1.5 hover:text-foreground">
                    <Mail aria-hidden className="size-3.5" />
                    {client.email}
                  </a>
                ) : (
                  <Pill tone="warn">No Email</Pill>
                )}
                {client.phone ? (
                  <a href={`tel:${client.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 hover:text-foreground">
                    <Phone aria-hidden className="size-3.5" />
                    {client.phone}
                  </a>
                ) : null}
                {client.address ? (
                  <a href={`https://maps.google.com/?q=${encodeURIComponent(client.address)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground">
                    <MapPin aria-hidden className="size-3.5" />
                    {client.address}
                  </a>
                ) : null}
                <span>Client since {formatDate(client.createdAt.toISOString().slice(0, 10))}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            <Link href={`/projects/new?client=${client.id}`} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground">
              New Project
            </Link>
            <HelpLink route="/clients/[clientId]" />
          </div>
        </div>
        <dl className={cn("mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/70 ring-1 ring-border/70 sm:grid-cols-3", showMoney ? "lg:grid-cols-6" : "lg:grid-cols-3")}>
          {facts.map((f) => (
            <div key={f.label} className="bg-background/60 px-4 py-3">
              <dt className="text-xs text-muted-foreground">{f.label}</dt>
              <dd className={cn("mt-0.5 truncate text-[15px] font-medium", f.tone === "warn" && "text-destructive")}>{f.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-label="Projects" className="min-w-0">
          <h2 className="mb-4 text-[1.75rem]">Projects</h2>
          {projects.length ? (
            <ul className="grid gap-5 sm:grid-cols-2">
              {projects.map(({ project, clientName }) => (
                <li key={project.id}>
                  <ProjectCard
                    p={{
                      id: project.id,
                      name: project.name,
                      clientName,
                      stage: project.stage,
                      budgetCents: project.budgetCents,
                      rooms: covers.get(project.id)?.rooms ?? 0,
                      cover: covers.get(project.id)?.cover ?? null,
                      updated: formatTimestamp(project.updatedAt),
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No projects yet">Start a project for this client to begin the brief, rooms and budget.</EmptyState>
          )}
        </section>

        <div className="grid min-w-0 gap-6 xl:sticky xl:top-6">
          <Panel className="rise" title="Details" bodyClassName="pt-4">
            <ClientForm clientId={client.id} initial={{ name: client.name, email: client.email ?? "", phone: client.phone ?? "", address: client.address ?? "", notes: client.notes ?? "" }} />
          </Panel>
          <Panel className="rise" title="Portal Access" description="People who can sign in to see this client's presentations and invoices." flush={portal.length > 0}>
            {portal.length ? (
              <PanelList>
                {portal.map((p) => (
                  <PanelRow key={p.userId} className="py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium">{p.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">{p.lastSeen ? `Active ${formatTimestamp(p.lastSeen)}` : "Never signed in"}</span>
                  </PanelRow>
                ))}
              </PanelList>
            ) : (
              <p className="text-sm text-muted-foreground">Invite them from a project&apos;s Presentations page.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
