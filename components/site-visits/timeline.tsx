"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { sendPhotoToInspiration } from "@/app/(app)/projects/visit-actions";
import { Pill } from "@/components/ui/panel";
import { formatMeasurement } from "@/lib/site-visits/measure";

export type TimelineItem = {
  id: string;
  kind: "photo" | "voice" | "note" | "measurement";
  roomId: string | null;
  roomName: string | null;
  text: string | null;
  measurement: { label: string; valueMm: number } | null;
  transcribed: boolean;
  inInspiration: boolean;
  time: string;
};

const kindLabel = { photo: "Photo", voice: "Voice Note", note: "Note", measurement: "Measurement" };

/** One captured item: its kind, room and time, then the photo, recording, note or measurement. */
export function VisitItemBody({ item }: { item: TimelineItem }) {
  const file = `/api/site-visits/${item.id}/file`;
  return (
    <div className="flex items-start gap-4">
      {item.kind === "photo" ? (
        <a href={file} target="_blank" rel="noreferrer" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={file} alt={`Photo${item.roomName ? ` of the ${item.roomName}` : ""}`} loading="lazy" className="size-20 rounded-lg object-cover ring-1 ring-foreground/10 sm:size-24" />
        </a>
      ) : null}
      <div className="grid min-w-0 flex-1 gap-1 text-sm">
        <p className="text-[13px] text-muted-foreground">
          <span className="font-medium text-foreground">{kindLabel[item.kind]}</span>, {item.roomName ?? "no room"}, {item.time}
        </p>
        {item.kind === "measurement" && item.measurement ? <p className="text-base font-medium tabular-nums">{formatMeasurement(item.measurement)}</p> : null}
        {item.kind === "note" ? <p className="whitespace-pre-line break-words leading-relaxed">{item.text}</p> : null}
        {item.kind === "voice" ? (
          <>
            <audio controls preload="none" src={file} className="h-11 w-full max-w-md">
              <track kind="captions" />
            </audio>
            {item.text ? <p className="break-words leading-relaxed">{item.text}</p> : item.transcribed ? <p className="text-sm text-muted-foreground">This recording could not be transcribed.</p> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

/** Copies a site visit photo to the project's Inspiration as a photo of the room as it is today. */
export function PhotoToInspiration({ itemId, done }: { itemId: string; done: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  if (done) return <Pill tone="good">In Inspiration</Pill>;
  return (
    <button
      type="button"
      disabled={pending}
      className="inline-flex min-h-11 items-center justify-self-start text-[13px] font-medium underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground disabled:text-muted-foreground pointer-fine:min-h-0"
      onClick={async () => {
        setPending(true);
        const r = await sendPhotoToInspiration(itemId).catch(() => null);
        if (r?.ok) toast.success("Added to Inspiration as an existing room photo");
        else toast.error(r && "formError" in r ? r.formError : "That did not work. Check your connection and try again.");
        router.refresh();
        setPending(false);
      }}
    >
      {pending ? "Adding" : "Add to Inspiration"}
    </button>
  );
}
