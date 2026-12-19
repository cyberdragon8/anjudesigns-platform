import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { legacyReportHref } from "@/lib/reports/tabs";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Reports" };

// Each report used to be a page of its own, such as /reports/projects. Each is now a tab of the Reports page, so
// older links, bookmarks and the monthly summary email land on the right tab with the same period and filters.
// The Reports page checks who may open which report.
export default async function OldReportPage({ params, searchParams }: PageProps<"/reports/[slug]">) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  redirect(legacyReportHref(slug, search));
}
