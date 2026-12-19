import Link from "next/link";
import { Pill } from "@/components/ui/panel";
import { fitLabels, type FitStatus } from "@/lib/sourcing/fit";
import type { FitNote } from "@/lib/sourcing/fit-notes";

const tones = { fits: "good", tight: "ochre", will_not_fit: "warn", no_size: "neutral" } as const;

/** What a fit result shows beside a product: the result as a word, and the line that explains it. Studio screens only. */
export type { FitNote } from "@/lib/sourcing/fit-notes";

/** A fit result as a word: Fits, Tight, Will Not Fit or No Size on File. Text only, never a coloured dot. */
export function FitPill({ status }: { status: FitStatus }) {
  return <Pill tone={tones[status]}>{fitLabels[status]}</Pill>;
}

/** The pill with its one line of explanation, linking to the project's Fit Check. */
export function FitLine({ note, projectId, className }: { note: FitNote; projectId?: string; className?: string }) {
  return (
    <p className={className ?? "mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground"}>
      <FitPill status={note.status} />
      <span>{note.text}</span>
      {projectId ? (
        <Link href={`/projects/${projectId}/fit`} className="underline underline-offset-4 hover:text-foreground">
          Fit Check
        </Link>
      ) : null}
    </p>
  );
}
