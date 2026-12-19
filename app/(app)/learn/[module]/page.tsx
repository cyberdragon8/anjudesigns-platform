import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { modulesFor } from "@/content/learn/modules";
import { requireContext } from "@/lib/auth/session";
import { byStep, moduleProgress } from "@/lib/learn/progress";
import { progressFor } from "@/lib/learn/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Learn" };

/** A module opens where the person left off: the first step not done yet. */
export default async function LearnModulePage({ params }: { params: Promise<{ module: string }> }) {
  const [ctx, { module: id }] = await Promise.all([requireContext(), params]);
  const mod = modulesFor(ctx.role).find((m) => m.id === id);
  // A module this person does not have (Finance for a designer, say) opens the Learn home instead.
  if (!mod) redirect("/learn");
  const progress = moduleProgress(mod, byStep(await progressFor(ctx.studio.id, ctx.user.id)));
  redirect(`/learn/${mod.id}/${progress.next.slug}`);
}
