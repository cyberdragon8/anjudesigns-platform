import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { readUnsubscribe } from "@/lib/email/unsubscribe";
import { UNSUBSCRIBE_VALID_DAYS } from "@/lib/email/unsubscribe-token";
import { privateLinkPage } from "@/lib/metadata";

export const instant = false;
// Opened from a private link in an email: a plain title, never indexed, and the link is not passed on as a referrer.
export const metadata = privateLinkPage("Unsubscribe");

type PageProps = { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string | string[] }> };

const lead = "mt-5 text-lg leading-relaxed text-foreground/80";
const primary = "inline-flex h-12 items-center rounded-full bg-primary px-7 text-[15px] font-medium text-primary-foreground";
const quiet = "inline-flex h-12 items-center rounded-full bg-card px-7 text-[15px] font-medium ring-1 ring-foreground/12 hover:ring-foreground/30";

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rise max-w-xl">
      <h1 className="text-[2.75rem] leading-[1.02] sm:text-5xl">{title}</h1>
      {children}
    </div>
  );
}

// Opening the page only shows what the link is for. Nothing changes until a button is pressed, so a mail scanner
// that opens links cannot unsubscribe anyone. The buttons are plain forms, so they work without scripts.
async function Unsubscribe({ params, searchParams }: PageProps) {
  const [{ token: raw }, { done }] = await Promise.all([params, searchParams]);
  const token = decodeURIComponent(raw);
  const view = await readUnsubscribe(token);
  if (view.state !== "ready" && view.state === "invalid") {
    return (
      <Message title="This Link Does Not Work">
        <p className={lead}>It may have been copied only in part. Open the link from the email again, or reply to the studio and ask to be taken off its list.</p>
      </Message>
    );
  }
  if (view.state !== "ready") {
    return (
      <Message title="This Link Has Expired">
        <p className={lead}>
          Unsubscribe links work for {UNSUBSCRIBE_VALID_DAYS} days after the message is sent. Use the link in a more recent message, or reply to the studio and ask to be taken off its list. If you have an account, sign in and open Notifications.
        </p>
      </Message>
    );
  }

  const { kind, studioName, target } = view;
  const what = target.channel === "sms" ? "texts" : "emails";
  const form = (scope: "kind" | "all" | "resubscribe", label: string, className: string) => (
    <form method="post" action={`/api/unsubscribe?token=${encodeURIComponent(token)}`}>
      <input type="hidden" name="scope" value={scope} />
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  );

  if (!view.subscribed || view.allStopped) {
    return (
      <Message title={done === "off" ? "You Are Unsubscribed" : "Already Unsubscribed"}>
        <p className="eyebrow mb-3 mt-6">{studioName}</p>
        <p className={lead}>
          {view.allStopped ? `${studioName} will not send optional ${what} to ${target.address} any more.` : `${studioName} will not send ${kind.name} ${what} to ${target.address} any more.`} This took effect straight away.
        </p>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">You will still get messages you need, such as sign in codes, documents to sign and invoices.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          {form("resubscribe", "Turn These Back On", quiet)}
          {!view.allStopped ? form("all", `Stop All Optional ${target.channel === "sms" ? "Texts" : "Emails"}`, quiet) : null}
        </div>
      </Message>
    );
  }

  return (
    <Message title={done === "on" ? "Turned Back On" : `Stop ${kind.name} ${target.channel === "sms" ? "Texts" : "Emails"}?`}>
      <p className="eyebrow mb-3 mt-6">{studioName}</p>
      <p className={lead}>
        {done === "on" ? `${studioName} can send ${kind.name} ${what} to ${target.address} again.` : `${kind.description ?? kind.name} Sent by ${studioName} to ${target.address}.`}
      </p>
      <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">Unsubscribing takes effect straight away. You will still get messages you need, such as sign in codes, documents to sign and invoices.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {form("kind", "Unsubscribe", primary)}
        {form("all", `Stop All Optional ${target.channel === "sms" ? "Texts" : "Emails"}`, quiet)}
      </div>
    </Message>
  );
}

export default function UnsubscribePage(props: PageProps) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <Logo className="mb-10 h-8" />
      <Suspense fallback={<p className="text-muted-foreground">Loading</p>}>
        <Unsubscribe {...props} />
      </Suspense>
    </main>
  );
}
