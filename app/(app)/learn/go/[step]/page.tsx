import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getModule, getStep } from "@/content/learn/modules";
import { requireContext } from "@/lib/auth/session";
import { resolveStepHref } from "@/lib/learn/resolve";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Learn" };

/**
 * Opens a lesson step's real page for Show Me and Practice. Pages that belong to a record open on the Practice Home
 * project when there is one, otherwise the latest project. The tour to run there is passed on in the address.
 */
export default async function LearnGoPage({ params, searchParams }: { params: Promise<{ step: string }>; searchParams: Promise<{ tour?: string; project?: string }> }) {
  const [ctx, { step: id }, query] = await Promise.all([requireContext(), params, searchParams]);
  const step = getStep(decodeURIComponent(id));
  if (!step || ctx.role === "client" || !step.roles.includes(ctx.role) || getModule(step.module)?.pendingCapture) notFound();
  const { href } = await resolveStepHref(ctx.studio.id, step, query.project);
  const tour = typeof query.tour === "string" ? query.tour : step.id;
  // A step pictured on one tab of a page, such as the Leads board on the All tab, opens on that tab too.
  const tab = step.capture.query && !step.capture.query.includes("[") ? new URLSearchParams(step.capture.query) : new URLSearchParams();
  if (tour !== "none") tab.set("tour", tour);
  const search = tab.toString();
  redirect(search ? `${href}?${search}` : href);
}
