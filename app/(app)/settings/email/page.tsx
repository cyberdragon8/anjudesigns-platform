import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton, CopyValue } from "@/components/mail/copy-button";
import { CodeAllButton, DigestToggle, MergeFieldList, SignatureForm, StudioMailForm, TemplateForm, TemplateRow, TestEmailButton } from "@/components/mail/settings-forms";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { identityLines } from "@/lib/email/footer";
import { platformIdentity, studioIdentity } from "@/lib/email/identity";
import { subscribedTo } from "@/lib/email/preferences";
import { projectAddress, studioInboxAddress, threadAddress } from "@/lib/mail/address";
import { requiredRecords } from "@/lib/mail/dns";
import { listSignatures, listTemplates } from "@/lib/mail/queries";
import { addressBook, codePrefixFor, getMailSettings } from "@/lib/mail/settings";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Email Settings" };

const step = "grid gap-1 rounded-xl bg-muted/50 px-4 py-3 text-sm";

export default async function EmailSettingsPage() {
  const ctx = await requirePermission("projects.manage");
  const admin = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_branding");
  const [settings, signatures, templates, sender, digestOn] = await Promise.all([
    getMailSettings(ctx.studio.id),
    listSignatures(ctx.studio.id),
    listTemplates(ctx.studio.id),
    studioIdentity(ctx.studio.id),
    // The digest choice lives with every other optional email. One made before that is still read.
    subscribedTo(ctx.studio.id, ctx.user.email, "mail_digest"),
  ]);
  const prefix = codePrefixFor(settings, ctx.studio.name);
  const book = addressBook(ctx.studio, settings);
  const exampleCode = `${prefix}-0042`;
  const records = requiredRecords({ fromAddress: settings.fromAddress, replyDomain: settings.replyDomain });
  const mine = signatures.find((s) => s.userId === ctx.user.id);
  const studioSig = signatures.find((s) => s.userId === null);
  const origin = `https://app.${process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "studioanju.com.au"}`;

  return (
    <>
      <PageHeader title="Email" intro="How project mail is sent, where replies arrive, templates, signatures and AI drafts." route="/settings/email" />

      <div className="grid gap-8">
        <Panel className="rise" title="Your Addresses" description="Every email about a project carries its code, so replies are filed on the project and kept out of everyone's own inbox.">
          {book ? (
            <dl className="grid gap-4 text-sm">
              <div className="grid gap-1.5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
                <dt className="font-medium">Studio Inbox</dt>
                <dd className="grid gap-1">
                  <CopyValue value={studioInboxAddress(book)} label="studio inbox address" />
                  <span className="text-muted-foreground">Forward your projects@ mailbox here. Mail that does not match a project waits in Needs Sorting.</span>
                </dd>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
                <dt className="font-medium">A Project&apos;s Address</dt>
                <dd className="grid gap-1">
                  <CopyValue value={projectAddress(book, exampleCode)} label="example project address" />
                  <span className="text-muted-foreground">For example {exampleCode}. Blind copy or forward mail from Outlook or Gmail here to log it on that project.</span>
                </dd>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
                <dt className="font-medium">Replies</dt>
                <dd className="text-muted-foreground">
                  Each conversation has its own reply address, such as <span className="break-all text-foreground">{threadAddress(book, exampleCode, "a1b2c3d4e5f6a7b8c9d0e1f2")}</span>, so a reply always finds its thread.
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Replies are not set up yet. Add a reply domain below, or ask Studio Anju support to turn on the shared reply address.</p>
          )}
          {!settings.replyDomain && book ? <p className="mt-4 text-sm text-muted-foreground">These use the shared Studio Anju reply address for now. Add your own reply domain below for addresses on your studio&apos;s domain.</p> : null}
        </Panel>

        {admin ? (
          <Panel className="rise" title="Sending and Project Codes">
            <div className="grid gap-6">
              <StudioMailForm
                nextNumber={settings.nextCodeNumber}
                initial={{ codePrefix: settings.codePrefix ?? prefix, fromNameStyle: settings.fromNameStyle === "studio" ? "studio" : "designer", fromAddress: settings.fromAddress ?? "", replyDomain: settings.replyDomain ?? "", aiDrafts: settings.aiDrafts, voice: settings.voice ?? "" }}
              />
              <div className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-5 text-sm text-muted-foreground">
                <span className="min-w-0 flex-1">Projects get a code the first time they send or receive mail. Changing the letters only affects new codes.</span>
                <CodeAllButton />
              </div>
            </div>
          </Panel>
        ) : null}

        <Panel
          className="rise"
          id="sender"
          title="Who Your Emails Are From"
          description="Every email to a client, supplier or trade ends with your business name, ABN, address and a way to reach you, and one line saying why they are receiving it. Optional emails, such as reminders, also carry an unsubscribe link."
          action={
            admin ? (
              <div className="flex flex-wrap gap-2">
                <Link href="/settings/email/previews" className="inline-flex h-10 items-center rounded-full bg-card px-5 font-medium ring-1 ring-foreground/12 hover:ring-foreground/30 pointer-coarse:h-11">
                  Preview Emails
                </Link>
                <Link href="/settings/email/log" className="inline-flex h-10 items-center rounded-full bg-card px-5 font-medium ring-1 ring-foreground/12 hover:ring-foreground/30 pointer-coarse:h-11">
                  Open the Email Log
                </Link>
              </div>
            ) : null
          }
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="grid content-start gap-1 rounded-xl bg-muted/50 px-4 py-3 text-sm">
              <span className="font-medium">On Emails From Your Studio</span>
              {identityLines(sender?.identity ?? { name: ctx.studio.name }).map((line) => (
                <span key={line} className="text-muted-foreground">
                  {line}
                </span>
              ))}
            </div>
            <div className="grid content-start gap-1 rounded-xl bg-muted/50 px-4 py-3 text-sm">
              <span className="font-medium">On Platform Emails to Your Team</span>
              {identityLines(platformIdentity()).map((line) => (
                <span key={line} className="text-muted-foreground">
                  {line}
                </span>
              ))}
              <span className="text-muted-foreground">Sign in codes, security notices and summaries are sent by the platform.</span>
            </div>
          </div>
          {sender?.missing.length ? (
            <p role="status" className="mt-5 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
              Still to add: {sender.missing.join(", ")}. Australian law expects commercial emails to say clearly who sent them and how to reach them.{" "}
              {admin ? (
                <Link href="/settings/proposals?section=studio" className="font-medium underline underline-offset-4">
                  Add Your Studio Details
                </Link>
              ) : (
                "Ask a studio admin to add them under Settings, Proposals."
              )}
            </p>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">
              These come from your studio details under{" "}
              {admin ? (
                <Link href="/settings/proposals?section=studio" className="text-foreground underline underline-offset-4">
                  Settings, Proposals
                </Link>
              ) : (
                "Settings, Proposals"
              )}
              , the same details that go on your agreements.
            </p>
          )}
        </Panel>

        <Panel className="rise" title="Setup Steps" description="Done once, by whoever looks after your domain. Each value can be copied.">
          <ol className="grid gap-3">
            <li className={step}>
              <span className="font-medium">1. Add your sending domain in Resend</span>
              <span className="text-muted-foreground">In Resend, add the domain of your Send From address{settings.fromAddress ? ` (${settings.fromAddress.split("@")[1]})` : ""} and add the records below at your DNS provider. Resend shows the exact values, which differ by region.</span>
            </li>
            <li className={step}>
              <span className="font-medium">2. Add your reply domain in Resend and turn on receiving</span>
              <span className="text-muted-foreground">Add {settings.replyDomain ?? "a reply subdomain such as reply.yourstudio.com.au"} as its own domain, switch on Receiving, then add its MX record below. Use a subdomain so your normal email is untouched.</span>
            </li>
            <li className={step}>
              <span className="font-medium">3. Point Resend&apos;s webhook here</span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="min-w-0 break-all text-foreground">{`${origin}/api/webhooks/resend-inbound`}</span>
                <CopyButton value={`${origin}/api/webhooks/resend-inbound`} label="webhook address" />
              </span>
              <span className="text-muted-foreground">Choose the events email.received, email.delivered, email.bounced, email.complained and email.failed. The signing secret goes in RESEND_WEBHOOK_SECRET.</span>
            </li>
            <li className={step}>
              <span className="font-medium">4. Forward your projects@ mailbox</span>
              <span className="text-muted-foreground">In Microsoft 365 or Google Workspace, forward projects@ to {book ? studioInboxAddress(book) : "your studio inbox address above"}.</span>
            </li>
          </ol>

          {records.length ? (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <caption className="sr-only">DNS records to add</caption>
                <thead className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Type</th>
                    <th className="py-2 pr-3 font-semibold">Host</th>
                    <th className="py-2 pr-3 font-semibold">Value</th>
                    <th className="py-2 font-semibold">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {records.map((r) => (
                    <tr key={`${r.type}-${r.host}-${r.purpose}`} className="align-top">
                      <td className="py-3 pr-3">
                        <Pill>{r.type}</Pill>
                        {r.priority ? <span className="mt-1 block text-xs text-muted-foreground">Priority {r.priority}</span> : null}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="flex items-center gap-2">
                          <span className="break-all">{r.host}</span>
                          <CopyButton value={r.host} label={`${r.type} host`} />
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        {r.copyFromProvider && !r.value.startsWith("v=") ? (
                          <span className="text-muted-foreground">{r.value}</span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <span className="break-all">{r.value}</span>
                            <CopyButton value={r.value} label={`${r.type} value`} />
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-muted-foreground">{r.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-6 text-sm text-muted-foreground">Save a Send From address and a reply domain above to see the exact records to add.</p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-border/70 pt-5">
            <TestEmailButton />
            <span className="text-sm text-muted-foreground">Sends to {ctx.user.email} from your sending identity. Reply to it to test replies.</span>
          </div>
        </Panel>

        <Panel className="rise" title="Your Signature" description="Added under every email you send. Choose another, or none, when writing.">
          <SignatureForm scope="mine" initial={{ name: mine?.name ?? ctx.user.name, title: mine?.title ?? "", phone: mine?.phone ?? "", showLogo: mine?.showLogo ?? true, extra: mine?.extra ?? "" }} />
        </Panel>

        {admin ? (
          <Panel className="rise" title="Studio Signature" description="Used for anyone in the team who has not set their own, with their name.">
            <SignatureForm scope="studio" initial={{ name: studioSig?.name ?? ctx.studio.name, title: studioSig?.title ?? "", phone: studioSig?.phone ?? "", showLogo: studioSig?.showLogo ?? true, extra: studioSig?.extra ?? "" }} />
          </Panel>
        ) : null}

        <Panel className="rise" title="Templates" description="Choose one when writing and its fields fill in from the project. Built-in templates can be edited and reset." flush>
          <PanelList label="Templates">
            {templates.map((t) => (
              <PanelRow key={t.id}>
                <TemplateRow template={t} />
              </PanelRow>
            ))}
          </PanelList>
          <div className="grid gap-6 border-t border-border/70 px-6 py-6 sm:px-8">
            <details>
              <summary className="cursor-pointer text-sm font-medium pointer-coarse:min-h-11">Add a Template</summary>
              <div className="mt-4">
                <TemplateForm templateId={null} />
              </div>
            </details>
            <details>
              <summary className="cursor-pointer text-sm font-medium pointer-coarse:min-h-11">Fields You Can Use</summary>
              <div className="mt-4">
                <MergeFieldList />
                <p className="mt-3 text-sm text-muted-foreground">Anything else in braces, such as {"{booking.date}"}, is highlighted when writing and must be filled in before the email can be sent.</p>
              </div>
            </details>
          </div>
        </Panel>

        <Panel className="rise" title="Daily Digest">
          <DigestToggle initial={digestOn} />
        </Panel>
      </div>
    </>
  );
}
