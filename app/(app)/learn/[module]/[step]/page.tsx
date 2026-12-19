import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getModule, getStep, modulesFor } from "@/content/learn/modules";
import { captured } from "@/content/learn/manifest";
import { StepViewer } from "@/components/learn/step-viewer";
import { requireContext } from "@/lib/auth/session";
import { practiceProjectId } from "@/lib/learn/practice";
import { byStep, stepState } from "@/lib/learn/progress";
import { progressFor } from "@/lib/learn/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ module: string; step: string }> }): Promise<Metadata> {
  const { module: m, step: s } = await params;
  const mod = getModule(m);
  const step = getStep(`${m}.${s}`);
  return { title: mod && step ? `${step.title}: ${mod.title} | Learn` : "Learn" };
}

export default async function LearnStepPage({ params, searchParams }: { params: Promise<{ module: string; step: string }>; searchParams: Promise<{ refresher?: string }> }) {
  const [ctx, { module: moduleId, step: slug }, query] = await Promise.all([requireContext(), params, searchParams]);
  const mod = modulesFor(ctx.role).find((m) => m.id === moduleId);
  if (!mod) notFound();
  const records = byStep(await progressFor(ctx.studio.id, ctx.user.id));
  // A refresher walks only the steps that changed since the person finished them.
  const refresher = query.refresher === "1";
  const changed = mod.steps.filter((s) => stepState(s, records.get(s.id)) === "updated");
  const steps = refresher && changed.length ? changed : mod.steps;
  const index = steps.findIndex((s) => s.slug === slug);
  if (index < 0) notFound();
  const step = steps[index];
  const practice = await practiceProjectId(ctx.studio.id);
  const mods = modulesFor(ctx.role).filter((m) => !m.pendingCapture);
  const nextModule = mods[mods.findIndex((m) => m.id === mod.id) + 1];

  return (
    <StepViewer
      module={{ id: mod.id, title: mod.title, icon: mod.icon, pending: Boolean(mod.pendingCapture) }}
      steps={steps.map((s) => ({ id: s.id, slug: s.slug, title: s.title, caption: s.caption, line: s.line ?? null, help: s.help, route: s.route, target: s.target, state: stepState(s, records.get(s.id)) }))}
      index={index}
      shot={captured(step.id) ?? null}
      nextShot={steps[index + 1] ? (captured(steps[index + 1].id) ?? null) : null}
      refresher={refresher && changed.length > 0}
      practiceProjectId={practice}
      nextModule={nextModule && nextModule.id !== mod.id ? { id: nextModule.id, title: nextModule.title } : null}
    />
  );
}
