import type { Metadata } from "next";
import { AudioLines } from "lucide-react";
import Link from "next/link";
import { NewMeeting } from "@/components/meetings/new-meeting";
import { SectionHeader } from "@/components/shell/page-header";
import { EmptyState, Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { listMeetings } from "@/lib/meetings/queries";
import { loadProject } from "@/lib/projects/load";
import { projectPrefix } from "@/lib/storage";
import { meetingKindLabel } from "@/lib/validation/assistants";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Meeting Notes" };

const statusText: Record<string, string> = { capturing: "Not Summarised Yet", processing: "Being Summarised", ready: "Notes Ready", failed: "Could Not Be Summarised" };
const tone: Record<string, "ink" | "neutral" | "brand" | "warn"> = { capturing: "ink", processing: "neutral", ready: "brand", failed: "warn" };
const sourceText: Record<string, string> = { recording: "Recorded here", upload: "Uploaded audio", notes: "Typed notes" };

export default async function MeetingsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const meetings = await listMeetings(ctx.studio.id, project.id);
  const base = `/projects/${project.id}`;
  const today = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  return (
    <>
      <SectionHeader title="Meeting Notes" intro="Record or write up site visit conversations and client calls. AI drafts the summary, decisions, changes to the brief and tasks, and you accept what is right." route="/projects/[projectId]/meetings" />

      <NewMeeting projectId={project.id} uploadPrefix={projectPrefix(ctx.studio.id, project.id)} defaultTitle={`Client Meeting ${today}`} />

      <div className="mt-8">
        {meetings.length ? (
          <Panel title="Past Meetings" flush>
            <PanelList label="Meetings">
              {meetings.map((m) => (
                <PanelRow key={m.id}>
                  <span className="min-w-0">
                    <Link href={`${base}/meetings/${m.id}`} className="inline-flex min-h-11 items-center font-medium break-words underline-offset-4 hover:underline pointer-fine:min-h-0">
                      {m.title}
                    </Link>
                    <span className="block text-sm text-muted-foreground">
                      {meetingKindLabel(m.kind)}, {formatTimestamp(m.heldAt)}, {sourceText[m.source] ?? "Notes"}
                    </span>
                    {m.summary ? <span className="mt-1 line-clamp-2 block max-w-2xl text-sm leading-relaxed">{m.summary}</span> : null}
                  </span>
                  <Pill tone={tone[m.status] ?? "neutral"}>{statusText[m.status] ?? "Saved"}</Pill>
                </PanelRow>
              ))}
            </PanelList>
          </Panel>
        ) : (
          <EmptyState icon={AudioLines} title="No meetings yet">
            Record your next client call or site visit conversation, or paste the notes you took. Recordings and transcripts are stored privately with this project.
          </EmptyState>
        )}
      </div>
    </>
  );
}
