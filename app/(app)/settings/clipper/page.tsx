import { Download } from "lucide-react";
import type { Metadata } from "next";
import { TokenManager } from "@/components/clipper/token-manager";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { listTokens } from "@/lib/clipper/auth";
import { formatDateTime, formatTimestamp } from "@/lib/format";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Web Clipper" };

const DOWNLOAD = "/downloads/studio-anju-web-clipper.zip";

const steps = [
  { title: "Download and Unzip", text: "Download the Web Clipper below and unzip it. Keep the folder somewhere it will stay, such as Documents." },
  { title: "Open Your Browser's Extensions Page", text: "In Chrome, go to chrome://extensions. In Edge, go to edge://extensions." },
  { title: "Turn On Developer Mode", text: "Chrome has the switch at the top right. Edge has it in the left side menu." },
  { title: "Choose Load Unpacked", text: "Pick the unzipped folder, the one that holds manifest.json. Studio Anju Web Clipper appears in the list." },
  { title: "Pin It and Connect", text: "Pin the Web Clipper to the toolbar, open it, and paste a token from this page." },
];

// Each person makes their own tokens here. A token is tied to the person and this studio.
export default async function ClipperSettingsPage() {
  const ctx = await requirePermission("suppliers.manage");
  const tokens = await listTokens(ctx.studio.id, ctx.user.id);

  return (
    <>
      <PageHeader title="Web Clipper" intro="Save a product from any website while you look at it, straight into your catalogue or onto a project item." route="/settings/clipper" />

      <div className="grid max-w-5xl gap-6">
        <Panel className="rise" title="Install the Extension" description="For Chrome and Edge on a computer. A store listing is on the way. Until then it is loaded by hand, which takes about two minutes.">
          <ol className="grid gap-4">
            {steps.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[2.25rem_1fr] gap-4">
                <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-muted font-heading text-lg">
                  {i + 1}
                </span>
                <div>
                  <p className="font-medium">{step.title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-border/70 pt-6">
            <a href={DOWNLOAD} download className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90">
              <Download aria-hidden className="size-4" strokeWidth={1.8} />
              Download the Web Clipper
            </a>
            <p className="text-sm text-muted-foreground">When a new version is released, download it again, replace the folder and choose Reload on the extensions page.</p>
          </div>
        </Panel>

        <Panel className="rise" title="Your Tokens" description={`The Web Clipper signs in as you, ${ctx.user.name}, with a personal token. A token can only clip products. It cannot read prices, clients or anything else, and you can revoke it at any time.`}>
          <TokenManager tokens={tokens.map((t) => ({ id: t.id, name: t.name, prefix: t.prefix, created: formatTimestamp(t.createdAt), lastUsed: t.lastUsedAt ? `Last used ${formatDateTime(t.lastUsedAt)}.` : "Not used yet." }))} />
        </Panel>

        <Panel className="rise" title="How It Treats Websites" description="The Web Clipper only reads the page you have open, in your own browser, when you click it.">
          <ul className="grid gap-2 text-sm leading-relaxed text-muted-foreground">
            <li>It never browses on its own, and it sends nothing until you choose Send.</li>
            <li>Pictures and specification files you tick are copied into your studio&apos;s library by Studio Anju, from public web addresses only.</li>
            <li>Check your trade agreement with a supplier before saving their trade-only prices or files.</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
