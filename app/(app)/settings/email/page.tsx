import { FileText, Inbox, PenLine, ScrollText, Settings2, Sparkles, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SettingsHeader, SettingsGrid, SettingsPage, settingsHeaderLink } from "@/components/settings/page-parts";
import { SettingsCard } from "@/components/settings/kit";
import { StatusLabel } from "@/components/settings/status-label";
import { CopyButton, CopyValue } from "@/components/mail/copy-button";
import { CodeAllButton, DigestToggle, MergeFieldList, SampleEmail, SignatureForm, StudioMailForm, TemplateForm, TemplateRow, TestEmailButton } from "@/components/mail/settings-forms";
import { SectionTabs } from "@/components/section/section-tabs";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { identityLines } from "@/lib/email/footer";
import { platformIdentity, studioIdentity } from "@/lib/email/identity";
import { subscribedTo } from "@/lib/email/preferences";
import { parseMailbox, projectAddress, studioInboxAddress, threadAddress } from "@/lib/mail/address";
import { requiredRecords } from "@/lib/mail/dns";
import { listSignatures, listTemplates } from "@/lib/mail/queries";
import { addressBook, codePrefixFor, getMailSettings, senderIdentity, sharedInboundDomain } from "@/lib/mail/settings";
import { exampleCode, inboxLine, sampleSubject, setupState } from "@/lib/mail/setup";
import { chooseSignature, renderSignature } from "@/lib/mail/signature";
import { resolveTab, tabHref } from "@/lib/section/tabs";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Email Settings" };

const tabs = ["setup", "signatures", "templates", "drafting"] as const;
type Tab = (typeof tabs)[number];
const tabLabels: Record<Tab, { label: string; icon: LucideIcon }> = {
  setup: { label: "Setup", icon: Settings2 },
  signatures: { label: "Signatures", icon: PenLine },
  templates: { label: "Templates", icon: FileText },
  drafting: { label: "Drafting", icon: Sparkles },
};
// Older links to a part of this page, by its anchor name.
const legacy: Record<string, Tab> = { sender: "setup", replies: "setup", signature: "signatures", digest: "drafting" };

export default async function EmailSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [ctx, params] = await Promise.all([requirePermission("projects.manage"), searchParams]);
  const admin = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_branding");
  const tab = resolveTab(params.tab, tabs, legacy);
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
  const sampleCode = `${prefix}-0042`;
  const records = requiredRecords({ fromAddress: settings.fromAddress, replyDomain: settings.replyDomain });
  const mine = signatures.find((s) => s.userId === ctx.user.id);
  const studioSig = signatures.find((s) => s.userId === null);
  const state = setupState({ missingDetails: sender?.missing.length ?? 0, replyDomain: settings.replyDomain, sharedReplies: Boolean(sharedInboundDomain()) });
  const platformAddress = parseMailbox(process.env.EMAIL_FROM ?? "")?.email ?? "projects@studioanju.com.au";
  const signature = renderSignature(chooseSignature(signatures, { id: ctx.user.id, name: ctx.user.name }), { name: ctx.studio.name }).text;
  const preview = { studioName: ctx.studio.name, userName: ctx.user.name, platformAddress, sharedReplies: Boolean(sharedInboundDomain()), signature };
  const identity = senderIdentity(settings, ctx.studio.name, ctx.user.name);
  const mailInitial = { codePrefix: settings.codePrefix ?? prefix, fromNameStyle: settings.fromNameStyle === "studio" ? ("studio" as const) : ("designer" as const), fromAddress: settings.fromAddress ?? "", replyDomain: settings.replyDomain ?? "", aiDrafts: settings.aiDrafts, voice: settings.voice ?? "" };

  const sendingReady = state.sending === "ready";
  const repliesReady = state.replies === "ready";

  // The status of sending and replies, one row each, with the one thing to do when it is not ready.
  const statusCard = (
    <SettingsCard title="Email Status" line="What clients see working today." status={sendingReady && repliesReady ? { tone: "good", text: "Ready" } : { tone: "attention", text: "Needs Setting Up" }}>
      <dl className="grid gap-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <dt className="font-medium">Sending</dt>
          <dd>
            <StatusLabel tone={sendingReady ? "good" : "attention"}>{sendingReady ? "Ready" : "Needs Setting Up"}</StatusLabel>
          </dd>
          {sendingReady ? null : (
            <dd className="basis-full text-muted-foreground">
              {admin ? (
                <Link href="/settings/proposals?section=studio" className="font-medium text-foreground underline underline-offset-4">
                  Add Studio Details
                </Link>
              ) : (
                "Ask a studio admin to add your studio details."
              )}
            </dd>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border/70 pt-3">
          <dt className="font-medium">Replies</dt>
          <dd>
            <StatusLabel tone={repliesReady ? "good" : "attention"}>{repliesReady ? "Ready" : "Not Set Up"}</StatusLabel>
          </dd>
          {repliesReady || !admin ? null : (
            <dd className="basis-full">
              <a href="#replies" className="font-medium underline underline-offset-4">
                Set Up Replies
              </a>
            </dd>
          )}
        </div>
      </dl>
    </SettingsCard>
  );

  const addressesCard = (
    <SettingsCard
      title="Your Addresses"
      line="Mail sent to these is filed on the right project."
      status={book ? undefined : { tone: "waiting", text: "Waiting on Replies" }}
      explain={book ? <p>Each conversation also gets its own reply address, such as {threadAddress(book, sampleCode, "a1b2c3d4e5f6a7b8c9d0e1f2")}, so answers land on the right thread.</p> : undefined}
    >
      {book ? (
        <dl className="grid gap-3 text-sm">
          <div className="grid gap-1">
            <dt className="font-medium">Studio Inbox</dt>
            <dd className="grid gap-1">
              <CopyValue value={studioInboxAddress(book)} label="studio inbox address" />
              <span className="text-[13px] text-muted-foreground">Forward your projects@ mailbox here.</span>
            </dd>
          </div>
          <div className="grid gap-1">
            <dt className="font-medium">A Project&apos;s Address</dt>
            <dd className="grid gap-1">
              <CopyValue value={projectAddress(book, sampleCode)} label="example project address" />
              <span className="text-[13px] text-muted-foreground">Blind copy or forward mail here to log it on {sampleCode}.</span>
            </dd>
          </div>
        </dl>
      ) : null}
    </SettingsCard>
  );

  const senderCard = (
    <SettingsCard
      title="Who Your Emails Are From"
      line="The footer on every email to a client, supplier or trade."
      id="sender"
      status={sender?.missing.length ? { tone: "attention", text: "Details Missing" } : { tone: "good", text: "Complete" }}
    >
      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <div className="grid content-start gap-0.5">
          <span className="font-medium">From Your Studio</span>
          {identityLines(sender?.identity ?? { name: ctx.studio.name }).map((line) => (
            <span key={line} className="text-muted-foreground">
              {line}
            </span>
          ))}
        </div>
        <div className="grid content-start gap-0.5">
          <span className="font-medium">From the Platform</span>
          {identityLines(platformIdentity()).map((line) => (
            <span key={line} className="text-muted-foreground">
              {line}
            </span>
          ))}
        </div>
      </div>
      <p role="status" className={sender?.missing.length ? "mt-4 text-sm text-clay" : "mt-4 text-sm text-muted-foreground"}>
        {sender?.missing.length ? `Still to add: ${sender.missing.join(", ")}. ` : "From your studio details under Settings, Proposals. "}
        {admin ? (
          <Link href="/settings/proposals?section=studio" className="font-medium text-foreground underline underline-offset-4">
            {sender?.missing.length ? "Add Your Studio Details" : "Change Them"}
          </Link>
        ) : sender?.missing.length ? (
          "Ask a studio admin to add them."
        ) : null}
      </p>
    </SettingsCard>
  );

  const testCard = (
    <SettingsCard title="Send a Test Email" line={`Sends to ${ctx.user.email}. Reply to it to test replies.`}>
      <div>
        <TestEmailButton />
      </div>
    </SettingsCard>
  );

  return (
    <SettingsPage>
      <SettingsHeader
        title="Email"
        intro="How project mail is sent, signed and answered."
        route="/settings/email"
        actions={
          admin ? (
            <>
              <Link href="/settings/email/previews" className={settingsHeaderLink}>
                <Inbox aria-hidden className="size-4" strokeWidth={1.7} />
                Preview Emails
              </Link>
              <Link href="/settings/email/log" className={settingsHeaderLink}>
                <ScrollText aria-hidden className="size-4" strokeWidth={1.7} />
                Email Log
              </Link>
            </>
          ) : null
        }
      />

      <SectionTabs
        label="Email settings"
        current={tab}
        sticky={false}
        className="mb-6"
        items={tabs.map((key) => {
          const { label, icon: Icon } = tabLabels[key];
          return { key, label, href: tabHref("/settings/email", key, tabs), icon: <Icon /> };
        })}
      />

      {tab === "setup" ? (
        <SettingsGrid
          aside={
            <>
              {statusCard}
              {addressesCard}
              {senderCard}
              {admin ? (
                <SettingsCard title="Project Codes" line="Projects get a code the first time they send or receive mail.">
                  <div>
                    <CodeAllButton />
                  </div>
                </SettingsCard>
              ) : null}
            </>
          }
        >
          {admin ? (
            <SettingsCard title="Set Up Email" line="Three steps. The preview shows what a client receives.">
              <StudioMailForm initial={mailInitial} nextNumber={settings.nextCodeNumber} preview={preview} />
            </SettingsCard>
          ) : (
            <SettingsCard title="How Your Studio's Email Looks" line="Set by a studio admin.">
              <SampleEmail subject={sampleSubject(exampleCode(prefix, settings.nextCodeNumber) ?? sampleCode)} from={inboxLine(identity.fromName, settings.fromAddress ?? platformAddress)} signature={signature} />
            </SettingsCard>
          )}

          {records.length ? (
            <SettingsCard
              title="Records for Your Domain"
              line="Add these where your domain is managed."
              status={repliesReady ? { tone: "good", text: "Ready" } : { tone: "waiting", text: "Waiting on Your Domain" }}
              explain={
                <ol className="grid list-decimal gap-1 pl-5">
                  <li>Add the records below where your domain is managed. Each value can be copied.</li>
                  <li>Ask Studio Anju support to check your email domain and turn on replies for {settings.replyDomain ?? "your reply domain"}.</li>
                  <li>Forward your projects@ mailbox to {book ? studioInboxAddress(book) : "your studio inbox address"}.</li>
                  <li>Send a test email and reply to it.</li>
                </ol>
              }
            >
              <div className="-mx-5 overflow-x-auto sm:-mx-6">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <caption className="sr-only">DNS records to add</caption>
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-border/70">
                      <th className="py-2 pr-3 pl-5 font-medium sm:pl-6">Type</th>
                      <th className="py-2 pr-3 font-medium">Host</th>
                      <th className="py-2 pr-3 font-medium">Value</th>
                      <th className="py-2 pr-5 font-medium sm:pr-6">What It Does</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {records.map((r) => (
                      <tr key={`${r.type}-${r.host}-${r.purpose}`} className="align-top">
                        <td className="py-3 pr-3 pl-5 font-medium sm:pl-6">
                          {r.type}
                          {r.priority ? <span className="block text-xs font-normal text-muted-foreground">Priority {r.priority}</span> : null}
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
                        <td className="py-3 pr-5 text-muted-foreground sm:pr-6">{r.purpose}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SettingsCard>
          ) : null}

          {testCard}
        </SettingsGrid>
      ) : null}

      {tab === "signatures" ? (
        <SettingsGrid>
          <SettingsCard title="Your Signature" line="Added under every email you send. You can pick another when writing.">
            <SignatureForm scope="mine" initial={{ name: mine?.name ?? ctx.user.name, title: mine?.title ?? "", phone: mine?.phone ?? "", showLogo: mine?.showLogo ?? true, extra: mine?.extra ?? "" }} />
          </SettingsCard>
          {admin ? (
            <SettingsCard title="Studio Signature" line="For anyone without their own. Their name replaces this one.">
              <SignatureForm scope="studio" initial={{ name: studioSig?.name ?? ctx.studio.name, title: studioSig?.title ?? "", phone: studioSig?.phone ?? "", showLogo: studioSig?.showLogo ?? true, extra: studioSig?.extra ?? "" }} />
            </SettingsCard>
          ) : null}
        </SettingsGrid>
      ) : null}

      {tab === "templates" ? (
        <SettingsGrid>
          <SettingsCard
            title="Templates"
            line="Pick one when writing and its fields fill in from the project."
            status={{ tone: "neutral", text: templates.length === 1 ? "1 Template" : `${templates.length} Templates` }}
            explain={
              <>
                <MergeFieldList />
                <p>Anything else in braces, such as {"{booking.date}"}, is highlighted when writing and must be filled in before sending.</p>
              </>
            }
          >
            <ul aria-label="Templates" className="-mx-5 divide-y divide-border/70 border-y border-border/70 sm:-mx-6">
              {templates.map((t) => (
                <li key={t.id} className="px-5 py-3.5 sm:px-6">
                  <TemplateRow template={t} />
                </li>
              ))}
            </ul>
            <details className="mt-4">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium pointer-fine:min-h-0">Add a Template</summary>
              <div className="mt-4">
                <TemplateForm templateId={null} />
              </div>
            </details>
          </SettingsCard>
        </SettingsGrid>
      ) : null}

      {tab === "drafting" ? (
        <SettingsGrid>
          {admin ? (
            <SettingsCard title="AI Drafts" line="For the whole studio." status={settings.aiDrafts ? { tone: "good", text: "On" } : { tone: "neutral", text: "Off" }}>
              <StudioMailForm initial={mailInitial} nextNumber={settings.nextCodeNumber} preview={preview} part="drafting" />
            </SettingsCard>
          ) : null}
          <SettingsCard title="Daily Digest" line="For you only.">
            <DigestToggle initial={digestOn} />
          </SettingsCard>
        </SettingsGrid>
      ) : null}
    </SettingsPage>
  );
}
