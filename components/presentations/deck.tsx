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
    <section aria-label={`Comments on ${section.title}`} className="mt-10 max-w-2xl border-t border-border pt-6">
      <h3 className="font-sans text-sm font-semibold tracking-normal">Comments</h3>
      {section.comments.length ? (
        <ul className="mt-3 grid gap-3">
          {section.comments.map((c) => (
            <li key={c.id} className={cn("border-l-2 pl-3", c.fromStudio ? "border-foreground" : "border-border")}>
              <p className="text-sm">
                <span className="font-semibold">{c.author}</span>
                <span className="text-muted-foreground">, {when.format(new Date(c.at))}</span>
              </p>
              <p className="whitespace-pre-line">{c.body}</p>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        noValidate
        className="mt-4 grid gap-2"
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
        <Textarea id={id} rows={2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={`${id}-msg`} className="bg-card" />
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
    <li className="grid gap-4 border-b border-border py-5 sm:grid-cols-[7rem_1fr]">
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
        <img src={item.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-square w-28 bg-muted object-cover" />
      ) : (
        <span className="flex aspect-square w-28 items-center justify-center bg-muted text-xs text-muted-foreground">No image</span>
      )}
      <div className="grid content-start gap-2">
        <p className="font-heading text-2xl leading-tight">{item.name}</p>
        <p>
          {item.product}
          {item.quantity > 1 ? `, quantity ${item.quantity}` : ""}
        </p>
        <p className="font-medium">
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
      <h2 className="text-4xl sm:text-5xl">{section.title}</h2>
      {section.body ? <p className="mt-4 max-w-2xl whitespace-pre-line text-lg leading-relaxed">{section.body}</p> : null}

      {section.kind === "moodboard" ? (
        <>
          {section.summary ? <p className="mt-6 max-w-3xl font-heading text-2xl leading-snug">{section.summary}</p> : null}
          {section.keywords.length ? <p className="mt-4 text-sm uppercase tracking-[0.15em] text-muted-foreground">{section.keywords.join(" / ")}</p> : null}
          {section.palette.length ? (
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
              {section.palette.map((c) => (
                <li key={c.hex + c.name} className="flex items-center gap-2 text-sm">
                  <span aria-hidden className="inline-block size-10 border border-border" style={{ backgroundColor: c.hex }} />
                  {c.name || c.hex}
                </li>
              ))}
            </ul>
          ) : null}
          {section.materials.length ? (
            <p className="mt-4 text-sm">
              <span className="font-semibold">Materials:</span> {section.materials.join(", ")}
            </p>
          ) : null}
          {section.imageIds.length ? (
            <ul className="mt-8 columns-2 gap-4 lg:columns-3">
              {section.imageIds.map((id) => (
                <li key={id} className="mb-4 break-inside-avoid">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
                  <img src={`/api/present/${presentationId}/image?image=${id}`} alt="Inspiration image" loading="lazy" className="w-full bg-muted" />
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      {section.kind === "render" ? (
        section.renderId ? (
          <figure className="mt-6">
            {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
            <img src={`/api/present/${presentationId}/image?render=${section.renderId}`} alt={`Render of ${section.roomName ?? "the room"}`} className="max-h-[70vh] w-full bg-muted object-contain" />
            <figcaption className="mt-2 text-sm text-muted-foreground">{RENDER_CAPTION}</figcaption>
          </figure>
        ) : (
          <p className="mt-6 text-muted-foreground">This render is no longer available.</p>
        )
      ) : null}

      {section.kind === "items" ? (
        section.items.length ? (
          <>
            <ul className="mt-6 border-t border-border">
              {section.items.map((item) => (
                <ItemRow key={item.slotId} item={item} presentationId={presentationId} sectionId={section.id} canDecide={canDecide} onDone={onDone} />
              ))}
            </ul>
            <p className="mt-4 text-lg">
              <span className="font-semibold">{section.roomName ?? "Room"} total:</span> {formatMoney(section.totalCents)} <span className="text-sm text-muted-foreground">including GST</span>
            </p>
          </>
        ) : (
          <p className="mt-6 text-muted-foreground">Nothing has been selected for this room yet.</p>
        )
      ) : null}

      {section.kind !== "note" ? (
        <div className="mt-8 grid gap-3">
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
      <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-3 sm:px-10">
        <span className="font-heading text-xl">{props.studioName}</span>
        <div className="flex items-center gap-5 text-sm">
          {props.preview ? <span className="bg-foreground px-2 py-0.5 text-background">Preview</span> : null}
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
      </header>

      <div ref={frame} className="flex-1 overflow-y-auto px-5 py-10 sm:px-10 sm:py-14">
        <main key={index} className="rise mx-auto max-w-5xl" aria-live="polite">
          {section ? (
            <Slide section={section} props={props} onDone={refresh} />
          ) : (
            <div className="flex min-h-[55vh] flex-col justify-center">
              {props.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- studio logo
                <img src={props.logoUrl} alt={props.studioName} className="mb-12 h-8 w-auto self-start" />
              ) : null}
              <p className="text-sm uppercase tracking-[0.25em] text-brand">{props.projectName}</p>
              <h1 className="mt-3 text-5xl leading-[1.05] sm:text-7xl">{props.title}</h1>
              {props.intro ? <p className="mt-6 max-w-2xl whitespace-pre-line text-lg leading-relaxed">{props.intro}</p> : null}
              <p className="mt-10 text-muted-foreground">Prepared for {props.viewerName}. Swipe or use Next to begin.</p>
            </div>
          )}
        </main>
      </div>

      <nav aria-label="Presentation screens" className="flex items-center justify-between gap-4 border-t border-border px-5 py-3 sm:px-10">
        <Button type="button" variant="outline" size="lg" disabled={index === 0} onClick={() => go(index - 1)}>
          Back
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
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
