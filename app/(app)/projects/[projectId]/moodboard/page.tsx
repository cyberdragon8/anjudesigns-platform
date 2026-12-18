import type { Metadata } from "next";
import Link from "next/link";
import { StoredImage, Swatches } from "@/components/inspiration/image";
import { getStyleProfile, listInspiration } from "@/lib/inspiration/queries";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Moodboard" };

export default async function MoodboardPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ room?: string }> }) {
  const { ctx, project, client } = await loadProject(params);
  const rooms = await listRooms(ctx.studio.id, project.id);
  const requested = (await searchParams).room;
  const room = rooms.find((r) => r.id === requested) ?? null;
  const [items, roomProfile, projectProfile] = await Promise.all([
    listInspiration(ctx.studio.id, project.id),
    room ? getStyleProfile(ctx.studio.id, project.id, room.id) : null,
    getStyleProfile(ctx.studio.id, project.id, null),
  ]);
  const profile = (roomProfile ?? projectProfile)?.content ?? null;
  const board = items.filter((i) => i.onMoodboard && i.source !== "photo" && (!room || i.roomId === room.id));
  const back = `/projects/${project.id}/inspiration${room ? `?room=${room.id}` : ""}`;

  return (
    <>
      <Link href={back} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        Back to Inspiration
      </Link>
      <header className="rise mb-12 mt-10 max-w-4xl">
        <p className="eyebrow text-brand">Moodboard</p>
        <h1 className="mt-4 text-[3.25rem] leading-[0.95] break-words sm:text-7xl lg:text-8xl">{room ? room.name : project.name}</h1>
        <p className="mt-5 text-[17px] text-muted-foreground">{[room ? project.name : null, client?.name].filter(Boolean).join(", ")}</p>
      </header>

      {profile ? (
        <section className="rise mb-14 grid gap-8 rounded-3xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-10 lg:grid-cols-[1.5fr_1fr] lg:gap-14" style={{ animationDelay: "80ms" }}>
          <div>
            <p className="max-w-2xl font-heading text-[1.75rem] leading-snug sm:text-[2.1rem]">{profile.summary}</p>
            {profile.keywords.length ? <p className="eyebrow mt-6 leading-relaxed">{profile.keywords.join(" / ")}</p> : null}
          </div>
          <div className="grid content-start gap-6 border-t border-border/70 pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <Swatches palette={profile.palette} size="size-10" />
            {profile.materials.length ? (
              <p className="text-sm leading-relaxed">
                <span className="font-semibold">Materials:</span> {profile.materials.join(", ")}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {board.length ? (
        <ul className="rise columns-2 gap-4 sm:gap-6 lg:columns-3" style={{ animationDelay: "160ms" }}>
          {board.map((item) => (
            <li key={item.id} className="mb-4 break-inside-avoid sm:mb-6">
              <figure>
                <div className="overflow-hidden rounded-2xl shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
                  <StoredImage itemId={item.id} alt={item.analysis?.description ?? item.title ?? "Moodboard image"} className="block w-full" />
                </div>
                {item.note ? <figcaption className="mt-3 px-1 font-heading text-lg leading-snug text-foreground/80">{item.note}</figcaption> : null}
              </figure>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-foreground/15 bg-background/60 px-6 py-8 text-muted-foreground sm:px-8">
          No images on this moodboard yet.{" "}
          <Link href={back} className="text-foreground underline underline-offset-4">
            Add some inspiration
          </Link>
          .
        </p>
      )}
    </>
  );
}
