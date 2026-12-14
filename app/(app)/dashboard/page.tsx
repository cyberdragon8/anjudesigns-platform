import type { Metadata } from "next";
import Link from "next/link";
import { HelpTip } from "@/components/help-tip";
import { PageHeader } from "@/components/shell/page-header";
import { can, roleLabels } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";
import { setupSteps } from "@/lib/studio/setup";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const ctx = await requireContext();
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const firstName = ctx.user.name.split(" ")[0];

  // Shown to studio admins until every step is done.
  const steps = can(actor, "studio.manage_branding") ? await setupSteps(ctx.studio.id) : [];
  const remaining = steps.filter((s) => !s.done).length;

  const links = [
    ...(ctx.role === "client" ? [{ href: "/portal", title: "Your Presentations", text: "See what your designer has shared, comment and approve." }] : []),
    ...(can(actor, "projects.manage") ? [{ href: "/projects", title: "Projects", text: "Create a project, or import a client proposal to start one." }] : []),
    ...(can(actor, "studio.manage_branding")
      ? [{ href: "/settings/branding", title: "Studio Branding", text: "Check the logo and colours your clients will see." }]
      : []),
    ...(ctx.role === "client" ? [{ href: "/help/viewing-a-presentation", title: "How Presentations Work", text: "Looking through, commenting and approving." }] : [{ href: "/help/getting-started", title: "Getting Started", text: "A short tour of the workspace." }]),
    { href: "/help/support", title: "Contact Support", text: "Ask a question or report a problem." },
  ];

  return (
    <>
      <PageHeader title={`Welcome, ${firstName}`} intro={ctx.role === "client" ? `Your designs from ${ctx.studio.name}.` : "Your studio workspace. More project tools are added here as each stage is released."} route="/dashboard" />

      <section className="rise grid gap-px border border-border bg-border sm:grid-cols-2" style={{ animationDelay: "80ms" }}>
        <div className="bg-card p-6">
          <p className="text-sm text-muted-foreground">Studio</p>
          <p className="mt-1 font-heading text-3xl">{ctx.studio.name}</p>
        </div>
        <div className="bg-card p-6">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            Your Role <HelpTip tip="dashboard.role" />
          </p>
          <p className="mt-1 font-heading text-3xl">{roleLabels[ctx.role]}</p>
        </div>
      </section>

      {remaining > 0 ? (
        <section className="rise mt-12" style={{ animationDelay: "120ms" }} aria-label="Studio setup">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 className="text-2xl">Set Up Your Studio</h2>
            <p className="text-sm text-muted-foreground">
              {steps.length - remaining} of {steps.length} done
            </p>
          </div>
          <ol className="mt-4 divide-y divide-border border-y border-border">
            {steps.map((step) => (
              <li key={step.key} className="flex items-baseline justify-between gap-6 py-4">
                <span>
                  {step.done ? (
                    <span className="font-medium text-muted-foreground line-through">{step.title}</span>
                  ) : (
                    <Link href={step.href} className="font-medium underline-offset-4 hover:underline">
                      {step.title}
                    </Link>
                  )}
                  <span className="mt-0.5 block text-sm text-muted-foreground">{step.text}</span>
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">{step.done ? "Done" : "To Do"}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="rise mt-12" style={{ animationDelay: "160ms" }}>
        <h2 className="text-2xl">Start Here</h2>
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="group flex items-baseline justify-between gap-6 py-4">
                <span>
                  <span className="font-medium group-hover:underline group-hover:underline-offset-4">{link.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{link.text}</span>
                </span>
                <span aria-hidden className="text-muted-foreground transition-transform group-hover:translate-x-1">
                  &rarr;
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
