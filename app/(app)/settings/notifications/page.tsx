import type { Metadata } from "next";
import { WeeklyEmailSwitch } from "@/components/settings/weekly-email-switch";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { weeklyEmailEnabled } from "@/lib/weekly/generate";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Notifications" };

// Each person chooses their own emails here. Nothing on this screen changes what anyone else receives.
export default async function NotificationsPage() {
  const ctx = await requirePermission("projects.manage");
  const enabled = await weeklyEmailEnabled(ctx.studio.id, ctx.user.id);
  return (
    <>
      <PageHeader title="Notifications" intro="Choose which emails Studio Anju sends you. These settings are yours alone." route="/settings/notifications" />
      <Panel
        title="Weekly Project Summary"
        description={
          ctx.role === "studio_admin"
            ? "Every Monday morning, one email covering every active project in the studio: what moved, what is stuck and what to chase next."
            : "Every Monday morning, one email covering the active projects you created: what moved, what is stuck and what to chase next."
        }
        action={<WeeklyEmailSwitch enabled={enabled} />}
      >
        <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          Sent to {ctx.user.email}. The summaries are still written and shown on each project&apos;s Overview when this is off.
        </p>
      </Panel>
    </>
  );
}
