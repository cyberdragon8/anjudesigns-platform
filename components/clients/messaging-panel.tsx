import { MessagingButton } from "@/components/clients/messaging-button";
import { Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { clientAddresses } from "@/lib/email/contact-view";
import { consentLabels, getKind } from "@/lib/email/kinds";
import { methodLabels, type PreferenceMethod } from "@/lib/email/preferences";
import { formatTimestamp } from "@/lib/format";

/**
 * What the studio may send each of a client's addresses: where consent came from, what the person has turned
 * off, and whether the address has bounced or been marked as spam. Also where a request to stop is recorded.
 */
export async function MessagingPanel({ studioId, clientId }: { studioId: string; clientId: string }) {
  const addresses = await clientAddresses(studioId, clientId);
  return (
    <Panel className="rise" id="messages" title="Messages and Consent" description="Service messages, such as sign in codes, documents to sign and invoices, always go. Optional ones, such as reminders, stop as soon as someone asks." flush={addresses.length > 0}>
      {addresses.length ? (
        <PanelList label="Addresses and mobiles">
          {addresses.map((a) => {
            const m = a.messaging;
            const everything = m.choices.find((c) => c.channel === a.channel && c.kind === "*");
            const stopped = everything ? !everything.subscribed : false;
            const off = m.choices.filter((c) => c.channel === a.channel && c.kind !== "*" && !c.subscribed);
            const consent = m.consent ? { ...consentLabels[m.consent.source], at: m.consent.recordedAt, recorded: m.consent.detail } : { ...consentLabels.added_by_studio, at: a.addedAt, recorded: null };
            const how = (method: string) => methodLabels[method as PreferenceMethod] ?? method;
            return (
              <PanelRow key={`${a.channel}:${a.address}`} className="items-start">
                <span className="grid min-w-0 gap-1.5 text-sm">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-medium">{a.address}</span>
                    <span className="text-muted-foreground">{a.who}</span>
                    {m.flag ? <Pill tone="warn">{m.flag.status === "complained" ? "Marked as Spam" : "Email Bounced"}</Pill> : null}
                    {stopped ? <Pill tone="warn">{a.channel === "sms" ? "Optional Texts Stopped" : "Optional Emails Stopped"}</Pill> : null}
                  </span>
                  {a.channel === "email" ? (
                    <span className="text-muted-foreground">
                      Consent: {consent.name}, {formatTimestamp(consent.at)}. {consent.detail}
                      {m.consent?.source === "enquiry_contact" || m.consent?.source === "enquiry_form" ? <span className="block">{consent.recorded}</span> : null}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Texts are sent only with an email, about this person&apos;s own project.</span>
                  )}
                  {m.flag ? <span className="text-muted-foreground">No optional email is sent to this address until the flag is cleared. {m.flag.detail}</span> : null}
                  {stopped && everything ? (
                    <span className="text-muted-foreground">
                      Stopped {formatTimestamp(everything.changedAt)}, {how(everything.method)}.
                    </span>
                  ) : null}
                  {off.map((c) => (
                    <span key={c.kind} className="text-muted-foreground">
                      Unsubscribed from {getKind(c.kind)?.name ?? c.kind}, {formatTimestamp(c.changedAt)}, {how(c.method)}.
                    </span>
                  ))}
                </span>
                {stopped ? (
                  everything?.method === "studio" ? (
                    <MessagingButton clientId={clientId} channel={a.channel} address={a.address} allow label={a.channel === "sms" ? "Allow Texts Again" : "Allow Optional Emails Again"} done="Optional messages allowed again" />
                  ) : null
                ) : (
                  <MessagingButton clientId={clientId} channel={a.channel} address={a.address} allow={false} label={a.channel === "sms" ? "Stop Texts to This Number" : "Stop Optional Emails"} done={a.channel === "sms" ? "Optional texts stopped" : "Optional emails stopped"} />
                )}
              </PanelRow>
            );
          })}
        </PanelList>
      ) : (
        <p className="text-muted-foreground">Add an email address or a mobile to this client to see what can be sent to it.</p>
      )}
    </Panel>
  );
}
