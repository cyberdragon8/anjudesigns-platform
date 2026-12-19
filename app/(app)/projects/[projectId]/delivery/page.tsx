import type { Metadata } from "next";
import { AreaLanding } from "@/components/projects/area-landing";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Delivery" };

export default function AreaPage({ params }: { params: Promise<{ projectId: string }> }) {
  return <AreaLanding params={params} area="delivery" />;
}
