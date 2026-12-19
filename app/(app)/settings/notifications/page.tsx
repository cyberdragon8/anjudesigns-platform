import type { Metadata } from "next";
import { MessageSwitch } from "@/components/settings/message-switch";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { requireContext } from "@/lib/auth/session";
import { allKinds, optionalKindsFor } from "@/lib/email/kinds";
import { contactMessaging, subscribedTo } from "@/lib/email/preferences";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Notifications" };

// Each person chooses their own optional emails here. Nothing on this screen changes what anyone else receives.
export default async function NotificationsPage() {
  const ctx = await requireContext();
  const client = ctx.role === "client";
  const kinds = optionalKindsFor(client ? "client" : "studio_user").filter((k) => k.id !== "monthly_summary" || ctx.role === "studio_admin");
  const [states, messaging] = await Promise.all([Promise.all(kinds.map((k) => subscribedTo(ctx.studio.id, ctx.user.email, k.id))), contactMessaging(ctx.studio.id, { email: ctx.user.email })]);
  const always = allKinds.filter((k) => k.class === "service" && k.audience.includes(client ? "client" : "studio_user"));
  const allStopped = messaging.choices.some((c) => c.channel === "email" && c.kind === "*" && !c.subscribed);

  const describe = (id: string, fallback?: string) =>
    id === "weekly_summary"
      ? ctx.role === "studio_admin"
        ? "Every Monday morning, one email covering every active project in the studio: what moved, what is stuck and what to chase next. The summaries still show on each project's Overview when this is off."
        : "Every Monday morning, one email covering the active projects you created: what moved, what is stuck and what to chase next. The summaries still show on each project's Overview when this is off."
      : fallback;

  return (
    <>
      <PageHeader title="Notifications" intro={`Choose which optional emails ${client ? ctx.studio.name : "Studio Anju"} sends to ${ctx.user.email}. These settings are yours alone, and a change applies straight away.`} route="/settings/notifications" />
      <div className="grid gap-8">
        {messaging.flag ? (
          <Panel className="rise" title="Emails to You Are Not Arriving">
            <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              {messaging.flag.status === "complained" ? "An email to this address was marked as spam" : "An email to this address bounced"}, so optional emails are paused whatever is switched on below. Ask {client ? ctx.studio.name : "a studio admin"} to check the address.
            </p>
          </Panel>
        ) : null}
        {allStopped ? (
          <Panel className="rise" title="All Optional Emails Are Stopped">
            <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">You chose to stop every optional email with an unsubscribe link. Nothing below is sent until you open that link again and choose Turn These Back On.</p>
          </Panel>
        ) : null}
        <Panel className="rise" title="Optional Emails" description="Each of these also carries its own unsubscribe link." flush>
          <PanelList label="Optional emails">
            {kinds.map((k, i) => (
              <PanelRow key={k.id} data-guide={k.id === "weekly_summary" ? "notifications.weekly" : undefined}>
                <span className="min-w-0 max-w-2xl">
                  <span className="block font-medium">{k.name}</span>
                  <span className="block text-[15px] leading-relaxed text-muted-foreground">{describe(k.id, k.description)}</span>
                </span>
                <MessageSwitch kind={k.id} name={k.name} enabled={states[i]} {...(k.id === "weekly_summary" ? { label: "Email me the weekly project summary", toastName: "Weekly summary email" } : {})} />
              </PanelRow>
            ))}
          </PanelList>
        </Panel>
        <Panel className="rise" title="Emails You Always Get" description="These are needed to use your account or to finish something you asked for, so they cannot be turned off.">
          <ul className="flex flex-wrap gap-2" aria-label="Emails that are always sent">
            {always.map((k) => (
              <li key={k.id}>
                <Pill>{k.name}</Pill>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
