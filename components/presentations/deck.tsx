"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { addComment, decide, recordOpen } from "@/app/present/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ClientItem, Decision, Section } from "@/lib/presentations/content";
import { formatMoney } from "@/lib/pricing/money";
import { RENDER_CAPTION } from "@/lib/renders/prompt";
import { cn } from "@/lib/utils";

type Props = { presentationId: string; title: string; intro: string | null; studioName: string; logoUrl: string | null; projectName: string; viewerName: string; canDecide: boolean; preview: boolean; sections: Section[] };

const when = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Australia/Brisbane" });
const link = "text-sm underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline";

function DecisionLine({ decision }: { decision: Decision | null }) {
  if (!decision) return null;
  return (
    <p className="text-sm">
      <span className="font-semibold">{decision.decision === "approved" ? "Approved" : "Declined"}</span> by {decision.by}, {when.format(new Date(decision.at))}
      {decision.note ? <span className="text-muted-foreground">. {decision.note}</span> : null}
    </p>
  );
}

function DecisionButtons({ presentationId, sectionId, slotId, what, current, onDone }: { presentationId: string; sectionId: string; slotId: string | null; what: string; current: Decision | null; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const noteId = useId();

  async function send(decision: "approved" | "declined") {
    setBusy(true);
    const result = await decide(presentationId, sectionId, slotId, { decision, note: decision === "declined" ? note : "" }).catch(() => null);
    setBusy(false);
    if (!result?.ok) return void toast.error(result?.formError ?? "That did not save. Check your connection and try again.");
    toast.success(decision === "approved" ? "Approved. Thank you." : "Noted. Your designer has been told.");
    setDeclining(false);
    setNote("");
    onDone();
  }

  if (declining) {
    return (
      <div className="grid max-w-md gap-2">
        <label htmlFor={noteId} className="text-sm font-medium">
          What Would You Like Changed?
        </label>
        <Textarea id={noteId} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="bg-card" />
        <div className="flex items-center gap-4">
          <Button type="button" variant="outline" disabled={busy} onClick={() => send("declined")}>
            {busy ? "Sending" : "Send to Designer"}
          </Button>
          <button type="button" className={link} onClick={() => setDeclining(false)}>
            Cancel
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" disabled={busy || current?.decision === "approved"} onClick={() => send("approved")} aria-label={`Approve ${what}`}>
        {current?.decision === "approved" ? "Approved" : "Approve"}
      </Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => setDeclining(true)} aria-label={`Ask for changes to ${what}`}>
        Ask for Changes
      </Button>
    </div>
  );
}

function Comments({ presentationId, section, onDone }: { presentationId: string; section: Section; onDone: () => void }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();
  return (
    <section aria-label={`Comments on ${section.title}`} className="mt-14 max-w-2xl rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
      <h3 className="eyebrow font-sans">Comments</h3>
      {section.comments.length ? (
        <ul className="mt-4 grid gap-3">
          {section.comments.map((c) => (
            <li key={c.id} className={cn("rounded-xl px-4 py-3", c.fromStudio ? "bg-foreground/[0.04] ring-1 ring-foreground/10" : "bg-background")}>
              <p className="text-sm">
                <span className="font-semibold">{c.author}</span>
                <span className="text-muted-foreground">, {when.format(new Date(c.at))}</span>
              </p>
              <p className="mt-0.5 whitespace-pre-line leading-relaxed">{c.body}</p>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        noValidate
        className="mt-5 grid gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!body.trim()) return setError("Write a comment first");
          if (body.length > 2000) return setError("Keep the comment under 2,000 characters");
          setError(null);
          setBusy(true);
          const result = await addComment(presentationId, section.id, { body }).catch(() => null);
          setBusy(false);
          if (!result?.ok) return setError(result?.formError ?? "That did not send. Check your connection and try again.");
          setBody("");
          toast.success("Comment added");
          onDone();
        }}
      >
        <label htmlFor={id} className="text-sm font-medium">
          Add a Comment
        </label>
        <Textarea id={id} rows={2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={`${id}-msg`} className="bg-background" />
        <div className="min-h-5">
          {error ? (
            <p id={`${id}-msg`} role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        <div>
          <Button type="submit" variant="outline" disabled={busy}>
            {busy ? "Sending" : "Send Comment"}
          </Button>
        </div>
      </form>
    </section>
  );
}

function ItemRow({ item, presentationId, sectionId, canDecide, onDone }: { item: ClientItem; presentationId: string; sectionId: string; canDecide: boolean; onDone: () => void }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
        <img src={item.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-[4/3] w-full bg-white object-contain p-6" />
      ) : (
        <span className="flex aspect-[4/3] w-full items-center justify-center bg-muted text-sm text-muted-foreground">No image</span>
      )}
      <div className="grid flex-1 content-start gap-2 border-t border-border/70 p-5 sm:p-6">
        <p className="font-heading text-[1.75rem] leading-tight">{item.name}</p>
        <p className="text-muted-foreground">
          {item.product}
          {item.quantity > 1 ? `, quantity ${item.quantity}` : ""}
        </p>
        <p className="mt-1 text-lg font-medium">
          {item.totalCents == null ? "Price to be confirmed" : formatMoney(item.totalCents)}
          {item.quantity > 1 && item.priceCents != null ? <span className="font-normal text-muted-foreground"> ({formatMoney(item.priceCents)} each)</span> : null}
        </p>
        <DecisionLine decision={item.decision} />
        {canDecide ? <DecisionButtons presentationId={presentationId} sectionId={sectionId} slotId={item.slotId} what={item.name} current={item.decision} onDone={onDone} /> : null}
      </div>
    </li>
  );
}

function Slide({ section, props, onDone }: { section: Section; props: Props; onDone: () => void }) {
  const { presentationId, canDecide } = props;
  return (
    <div>
      <h2 className="max-w-4xl text-[2.75rem] leading-[1.02] sm:text-6xl lg:text-7xl">{section.title}</h2>
      {section.body ? <p className="mt-6 max-w-2xl whitespace-pre-line text-lg leading-relaxed text-foreground/80 sm:text-xl">{section.body}</p> : null}

      {section.kind === "moodboard" ? (
        <>
          {section.summary ? <p className="mt-8 max-w-3xl font-heading text-[1.9rem] leading-snug sm:text-[2.25rem]">{section.summary}</p> : null}
          {section.keywords.length ? <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{section.keywords.join(" / ")}</p> : null}
          {section.palette.length ? (
            <ul className="mt-8 flex flex-wrap gap-x-4 gap-y-5">
              {section.palette.map((c) => (
                <li key={c.hex + c.name} className="flex w-20 flex-col gap-2 text-xs leading-snug text-foreground/80 sm:w-24">
                  <span aria-hidden className="block aspect-square w-full rounded-2xl shadow-[var(--shadow-soft)] ring-1 ring-foreground/10" style={{ backgroundColor: c.hex }} />
                  {c.name || c.hex}
                </li>
              ))}
            </ul>
          ) : null}
          {section.materials.length ? (
            <p className="mt-6 text-sm">
              <span className="font-semibold">Materials:</span> {section.materials.join(", ")}
            </p>
          ) : null}
          {section.imageIds.length ? (
            <ul className="mt-10 columns-2 gap-3 sm:gap-4 lg:columns-3">
              {section.imageIds.map((id) => (
                <li key={id} className="mb-3 break-inside-avoid sm:mb-4">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
                  <img src={`/api/present/${presentationId}/image?image=${id}`} alt="Inspiration image" loading="lazy" className="w-full rounded-2xl bg-muted shadow-[var(--shadow-soft)]" />
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      {section.kind === "render" ? (
        section.renderId ? (
          <figure className="-mx-5 mt-10 sm:mx-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
            <img src={`/api/present/${presentationId}/image?render=${section.renderId}`} alt={`Render of ${section.roomName ?? "the room"}`} className="max-h-[78vh] w-full bg-foreground/[0.04] object-contain shadow-[var(--shadow-lift)] sm:rounded-3xl" />
            <figcaption className="mt-3 px-5 text-sm text-muted-foreground sm:px-0">{RENDER_CAPTION}</figcaption>
          </figure>
        ) : (
          <p className="mt-8 text-muted-foreground">This render is no longer available.</p>
        )
      ) : null}

      {section.kind === "items" ? (
        section.items.length ? (
          <>
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {section.items.map((item) => (
                <ItemRow key={item.slotId} item={item} presentationId={presentationId} sectionId={section.id} canDecide={canDecide} onDone={onDone} />
              ))}
            </ul>
            <p className="mt-8 rounded-2xl bg-foreground px-6 py-5 text-lg text-background sm:px-8 sm:text-xl">
              <span className="font-semibold">{section.roomName ?? "Room"} total:</span> {formatMoney(section.totalCents)} <span className="text-sm text-background/75">including GST</span>
            </p>
          </>
        ) : (
          <p className="mt-8 text-muted-foreground">Nothing has been selected for this room yet.</p>
        )
      ) : null}

      {section.kind !== "note" ? (
        <div className="mt-10 grid gap-3">
          <DecisionLine decision={section.decision} />
          {canDecide ? <DecisionButtons presentationId={presentationId} sectionId={section.id} slotId={null} what={section.title} current={section.decision} onDone={onDone} /> : null}
        </div>
      ) : null}
      <Comments presentationId={presentationId} section={section} onDone={onDone} />
    </div>
  );
}

// The presentation as a set of screens. Swipe, use the arrow keys or the buttons to move between them.
export function Deck(props: Props) {
  const router = useRouter();
  const frame = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(0);
  const total = props.sections.length + 1;
  const go = (next: number) => setIndex(Math.max(0, Math.min(total - 1, next)));
  const refresh = () => router.refresh();

  useEffect(() => {
    void recordOpen(props.presentationId);
  }, [props.presentationId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("textarea, input, select")) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") setIndex((i) => Math.min(total - 1, i + 1));
      if (event.key === "ArrowLeft" || event.key === "PageUp") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  useEffect(() => {
    frame.current?.scrollTo({ top: 0 });
  }, [index]);

  const section = index === 0 ? null : props.sections[index - 1];
  // The opening screen leads with the first render, or failing that the first moodboard image.
  const cover =
    props.sections.flatMap((s) =>
      s.kind === "render" && s.renderId ? [`/api/present/${props.presentationId}/image?render=${s.renderId}`] : s.kind === "moodboard" && s.imageIds.length ? [`/api/present/${props.presentationId}/image?image=${s.imageIds[0]}`] : [],
    )[0] ?? null;

  return (
    <div
      className="flex min-h-dvh flex-col bg-background"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        if (!touch.current) return;
        const dx = e.changedTouches[0].clientX - touch.current.x;
        const dy = e.changedTouches[0].clientY - touch.current.y;
        touch.current = null;
        // A clear sideways swipe changes screen. Up and down still scrolls.
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1));
      }}
    >
      <header className="sticky top-0 z-20 border-b border-foreground/[0.06] bg-background/85 backdrop-blur-md">
        <div className="flex items-center justify-between gap-4 px-5 py-3 sm:px-10">
          <span className="min-w-0 truncate font-heading text-[1.4rem] leading-none">{props.studioName}</span>
          <div className="flex shrink-0 items-center gap-5 text-sm">
            {props.preview ? <span className="rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background">Preview</span> : null}
            <button
              type="button"
              className={link}
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void document.documentElement.requestFullscreen?.().catch(() => undefined);
              }}
            >
              Full Screen
            </button>
          </div>
        </div>
        <div aria-hidden className="h-0.5 bg-foreground/[0.06]">
          <div className="h-full bg-brand transition-[width] duration-500 ease-out" style={{ width: `${((index + 1) / total) * 100}%` }} />
        </div>
      </header>

      <div ref={frame} className="flex-1 overflow-y-auto px-5 py-10 sm:px-10 sm:py-16">
        <main key={index} className="rise mx-auto max-w-6xl" aria-live="polite">
          {section ? (
            <Slide section={section} props={props} onDone={refresh} />
          ) : (
            <div className={cn("grid min-h-[60vh] items-center gap-10", cover && "lg:grid-cols-[1fr_1.15fr] lg:gap-16")}>
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
                <img src={cover} alt="" className="-mx-5 aspect-[4/3] w-[calc(100%+2.5rem)] max-w-none bg-muted object-cover shadow-[var(--shadow-lift)] sm:mx-0 sm:w-full sm:rounded-3xl lg:order-2 lg:aspect-[4/5] lg:max-h-[72vh]" />
              ) : null}
              <div className="flex flex-col justify-center">
                {props.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- studio logo
                  <img src={props.logoUrl} alt={props.studioName} className="mb-12 h-8 w-auto self-start" />
                ) : null}
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-brand">{props.projectName}</p>
                <h1 className="mt-4 text-[3.25rem] leading-[1] sm:text-7xl lg:text-8xl">{props.title}</h1>
                {props.intro ? <p className="mt-8 max-w-xl whitespace-pre-line text-lg leading-relaxed text-foreground/80 sm:text-xl">{props.intro}</p> : null}
                <p className="mt-10 border-t border-foreground/10 pt-6 text-muted-foreground">Prepared for {props.viewerName}. Swipe or use Next to begin.</p>
              </div>
            </div>
          )}
        </main>
      </div>

      <nav aria-label="Presentation screens" className="sticky bottom-0 z-20 flex items-center justify-between gap-4 border-t border-foreground/[0.06] bg-background/85 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-10">
        <Button type="button" variant="outline" size="lg" disabled={index === 0} onClick={() => go(index - 1)}>
          Back
        </Button>
        <p className="min-w-0 truncate text-center text-sm text-muted-foreground" aria-live="polite">
          {index + 1} of {total}
          {section ? <span className="hidden sm:inline">, {section.title}</span> : null}
        </p>
        <Button type="button" size="lg" disabled={index === total - 1} onClick={() => go(index + 1)}>
          Next
        </Button>
      </nav>
    </div>
  );
}
