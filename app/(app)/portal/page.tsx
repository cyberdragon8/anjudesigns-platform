import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClientHome } from "@/components/portal/client-home";
import { requireContext } from "@/lib/auth/session";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Home" };

// What an invited client sees after signing in: their project at a glance, what is waiting on them,
// presentations, pictures, invoices and messages with the studio. The installed app opens here.
export default async function PortalPage({ searchParams }: PageProps<"/portal">) {
  const [ctx, { project }] = await Promise.all([requireContext(), searchParams]);
  // The studio has its own dashboard and inbox. This page is for clients.
  if (ctx.role !== "client") redirect("/dashboard");
  return <ClientHome ctx={ctx} projectId={typeof project === "string" ? project : null} basePath="/portal" />;
}
