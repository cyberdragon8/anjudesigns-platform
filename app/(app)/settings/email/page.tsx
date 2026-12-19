import { FileText, Inbox, PenLine, ScrollText, Settings2, Sparkles, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SettingsCard, StatusItem, StatusStrip } from "@/components/email/settings-kit";
import { CopyButton, CopyValue } from "@/components/mail/copy-button";
import { CodeAllButton, DigestToggle, MergeFieldList, SampleEmail, SignatureForm, StudioMailForm, TemplateForm, TemplateRow, TestEmailButton } from "@/components/mail/settings-forms";
import { Explain } from "@/components/section/explain";
import { QuietHeaderLink } from "@/components/section/header-actions";
import { SectionTabs } from "@/components/section/section-tabs";
import { SectionHeader } from "@/components/shell/page-header";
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

  return (
    <>
      <SectionHeader title="Email" intro="How project mail is sent, signed and answered." route="/settings/email">
        {admin ? (
          <>
            <QuietHeaderLink href="/settings/email/previews" icon={<Inbox />}>
              Preview Emails
            </QuietHeaderLink>
            <QuietHeaderLink href="/settings/email/log" icon={<ScrollText />}>
              Email Log
            </QuietHeaderLink>
          </>
        ) : null}
      </SectionHeader>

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
        <div className="grid gap-6">
          <StatusStrip label="Email status">
            <StatusItem
              label="Sending"
              state={state.sending === "ready" ? "Ready" : "Needs Setting Up"}
              tone={state.sending === "ready" ? "good" : "attention"}
              action={
                state.sending === "ready" ? null : admin ? (
                  <Link href="/settings/proposals?section=studio">Add Studio Details</Link>
                ) : (
                  <span className="text-muted-foreground">Ask a studio admin to add your studio details</span>
                )
              }
            />
            <StatusItem label="Replies" state={state.replies === "ready" ? "Ready" : "Not Set Up"} tone={state.replies === "ready" ? "good" : "attention"} action={state.replies === "ready" || !admin ? null : <a href="#replies">Set Up Replies</a>} />
          </StatusStrip>

          {admin ? (
            <SettingsCard title="Set Up Email" line="Three steps. The preview shows what a client receives.">
              <StudioMailForm initial={mailInitial} nextNumber={settings.nextCodeNumber} preview={preview} />
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span className="min-w-0 flex-1">Projects get a code the first time they send or receive mail. New letters only change new codes.</span>
                <CodeAllButton />
              </div>
            </SettingsCard>
          ) : (
            <SettingsCard title="How Your Studio's Email Looks" line="Set by a studio admin.">
              <SampleEmail subject={sampleSubject(exampleCode(prefix, settings.nextCodeNumber) ?? sampleCode)} from={inboxLine(identity.fromName, settings.fromAddress ?? platformAddress)} signature={signature} />
            </SettingsCard>
          )}

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <SettingsCard title="Your Addresses" line="Mail to these is filed on the right project.">
              {book ? (
                <dl className="grid gap-3 text-sm">
                  <div className="grid gap-1">
                    <dt className="font-medium">Studio Inbox</dt>
                    <dd className="grid gap-1">
                      <CopyValue value={studioInboxAddress(book)} label="studio inbox address" />
                      <span className="text-muted-foreground">Forward your projects@ mailbox here.</span>
                    </dd>
                  </div>
                  <div className="grid gap-1">
                    <dt className="font-medium">A Project&apos;s Address</dt>
                    <dd className="grid gap-1">
                      <CopyValue value={projectAddress(book, sampleCode)} label="example project address" />
                      <span className="text-muted-foreground">Blind copy or forward mail here to log it on {sampleCode}.</span>
                    </dd>
                  </div>
                  <div className="grid gap-1">
                    <dt className="font-medium">Replies</dt>
                    <dd className="text-muted-foreground">
                      Each conversation has its own, such as <span className="break-all text-foreground">{threadAddress(book, sampleCode, "a1b2c3d4e5f6a7b8c9d0e1f2")}</span>.
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">Replies are not set up yet, so there are no addresses to show.</p>
              )}
            </SettingsCard>

            <SettingsCard title="Who Your Emails Are From" line="The footer on every email to a client, supplier or trade." id="sender">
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
              {sender?.missing.length ? (
                <p role="status" className="mt-4 text-sm text-clay">
                  Still to add: {sender.missing.join(", ")}.{" "}
                  {admin ? (
                    <Link href="/settings/proposals?section=studio" className="font-medium underline underline-offset-4">
                      Add Your Studio Details
                    </Link>
                  ) : (
                    "Ask a studio admin to add them under Settings, Proposals."
                  )}
                </p>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  From your studio details under{" "}
                  {admin ? (
                    <Link href="/settings/proposals?section=studio" className="text-foreground underline underline-offset-4">
                      Settings, Proposals
                    </Link>
                  ) : (
                    "Settings, Proposals"
                  )}
                  .
                </p>
              )}
            </SettingsCard>
          </div>

          {records.length ? (
            <SettingsCard title="Records for Your Domain" line="Add these where your domain is managed. Each value can be copied.">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <caption className="sr-only">DNS records to add</caption>
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Type</th>
                      <th className="py-2 pr-3 font-medium">Host</th>
                      <th className="py-2 pr-3 font-medium">Value</th>
                      <th className="py-2 font-medium">What It Does</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {records.map((r) => (
                      <tr key={`${r.type}-${r.host}-${r.purpose}`} className="align-top">
                        <td className="py-3 pr-3 font-medium">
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
                        <td className="py-3 text-muted-foreground">{r.purpose}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Explain summary="How to Connect Your Domain">
                <ol className="grid list-decimal gap-1 pl-5">
                  <li>Add the records above where your domain is managed.</li>
                  <li>Ask Studio Anju support to check your email domain and turn on replies for {settings.replyDomain ?? "your reply domain"}.</li>
                  <li>Forward your projects@ mailbox to {book ? studioInboxAddress(book) : "your studio inbox address"}.</li>
                  <li>Send a test email and reply to it.</li>
                </ol>
              </Explain>
            </SettingsCard>
          ) : null}

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <TestEmailButton />
            <span className="text-muted-foreground">Sends to {ctx.user.email}. Reply to it to test replies.</span>
          </div>
        </div>
      ) : null}

      {tab === "signatures" ? (
        <div className="grid gap-6">
          <SettingsCard title="Your Signature" line="Added under every email you send. You can choose another when writing.">
            <SignatureForm scope="mine" initial={{ name: mine?.name ?? ctx.user.name, title: mine?.title ?? "", phone: mine?.phone ?? "", showLogo: mine?.showLogo ?? true, extra: mine?.extra ?? "" }} />
          </SettingsCard>
          {admin ? (
            <SettingsCard title="Studio Signature" line="For anyone who has not set their own. Their name replaces this one.">
              <SignatureForm scope="studio" initial={{ name: studioSig?.name ?? ctx.studio.name, title: studioSig?.title ?? "", phone: studioSig?.phone ?? "", showLogo: studioSig?.showLogo ?? true, extra: studioSig?.extra ?? "" }} />
            </SettingsCard>
          ) : null}
        </div>
      ) : null}

      {tab === "templates" ? (
        <SettingsCard title="Templates" line="Choose one when writing and its fields fill in from the project.">
          <ul aria-label="Templates" className="-mx-5 divide-y divide-border/70 border-y border-border/70 sm:-mx-6">
            {templates.map((t) => (
              <li key={t.id} className="px-5 py-3.5 sm:px-6">
                <TemplateRow template={t} />
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-3">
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
                <p className="mt-3 text-sm text-muted-foreground">Anything else in braces, such as {"{booking.date}"}, is highlighted when writing and must be filled in before sending.</p>
              </div>
            </details>
          </div>
        </SettingsCard>
      ) : null}

      {tab === "drafting" ? (
        <div className="grid gap-6">
          {admin ? (
            <SettingsCard title="AI Drafts" line="For the whole studio.">
              <StudioMailForm initial={mailInitial} nextNumber={settings.nextCodeNumber} preview={preview} part="drafting" />
            </SettingsCard>
          ) : null}
          <SettingsCard title="Daily Digest" line="For you only.">
            <DigestToggle initial={digestOn} />
          </SettingsCard>
        </div>
      ) : null}
    </>
  );
}
