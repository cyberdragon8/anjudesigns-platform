import { Mail } from "lucide-react";
import type { Metadata } from "next";
import { MessageSwitch } from "@/components/settings/message-switch";
import { SettingsCard } from "@/components/settings/kit";
import { SettingsGrid, SettingsHeader, SettingsPage } from "@/components/settings/page-parts";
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
        ? "Every Monday, what moved and what is stuck on every active project."
        : "Every Monday, what moved and what is stuck on the active projects you created."
      : fallback;

  return (
    <SettingsPage>
      <SettingsHeader title="Notifications" intro={`The optional emails sent to ${ctx.user.email}. Yours alone, and changes apply straight away.`} route="/settings/notifications" />
      <SettingsGrid>
        {messaging.flag ? (
          <SettingsCard title="Emails to You Are Not Arriving" status={{ tone: "attention", text: "Paused" }}>
            <p className="text-sm text-muted-foreground">
              {messaging.flag.status === "complained" ? "An email to this address was marked as spam" : "An email to this address bounced"}, so optional emails are paused whatever is switched on below. Ask {client ? ctx.studio.name : "a studio admin"} to check the address.
            </p>
          </SettingsCard>
        ) : null}
        {allStopped ? (
          <SettingsCard title="All Optional Emails Are Stopped" status={{ tone: "attention", text: "Stopped" }}>
            <p className="text-sm text-muted-foreground">You stopped every optional email from an unsubscribe link. Open that link again and choose Turn These Back On.</p>
          </SettingsCard>
        ) : null}
        <SettingsCard title="Optional Emails" line="Each one also carries its own unsubscribe link.">
          <ul aria-label="Optional emails" className="-mx-5 divide-y divide-border/70 border-t border-border/70 sm:-mx-6">
            {kinds.map((k, i) => (
              <li key={k.id} data-guide={k.id === "weekly_summary" ? "notifications.weekly" : undefined} className="flex items-center justify-between gap-4 px-5 py-3 sm:px-6">
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{k.name}</span>
                  <span className="block text-[13px] text-muted-foreground">{describe(k.id, k.description)}</span>
                </span>
                <MessageSwitch kind={k.id} name={k.name} enabled={states[i]} {...(k.id === "weekly_summary" ? { label: "Email me the weekly project summary", toastName: "Weekly summary email" } : {})} />
              </li>
            ))}
          </ul>
        </SettingsCard>
        <SettingsCard title="Emails You Always Get" line="Needed to use your account, so they cannot be turned off.">
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2" aria-label="Emails that are always sent">
            {always.map((k) => (
              <li key={k.id} className="flex items-center gap-1.5">
                <Mail aria-hidden className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                {k.name}
              </li>
            ))}
          </ul>
        </SettingsCard>
      </SettingsGrid>
    </SettingsPage>
  );
}
