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
      <Link href={back} className="text-sm underline underline-offset-4">
        Back to Inspiration
      </Link>
      <header className="rise mb-10 mt-8">
        <p className="text-sm uppercase tracking-[0.25em] text-brand">Moodboard</p>
        <h1 className="mt-2 text-5xl sm:text-6xl">{room ? room.name : project.name}</h1>
        <p className="mt-3 text-muted-foreground">{[room ? project.name : null, client?.name].filter(Boolean).join(", ")}</p>
      </header>

      {profile ? (
        <section className="rise mb-12 grid gap-8 border-y border-border py-8 lg:grid-cols-[1.4fr_1fr]" style={{ animationDelay: "80ms" }}>
          <div>
            <p className="max-w-2xl font-heading text-2xl leading-snug">{profile.summary}</p>
            {profile.keywords.length ? <p className="mt-4 text-sm uppercase tracking-[0.15em] text-muted-foreground">{profile.keywords.join(" / ")}</p> : null}
          </div>
          <div className="grid content-start gap-5">
            <Swatches palette={profile.palette} size="size-10" />
            {profile.materials.length ? (
              <p className="text-sm">
                <span className="font-semibold">Materials:</span> {profile.materials.join(", ")}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {board.length ? (
        <ul className="rise columns-2 gap-4 lg:columns-3" style={{ animationDelay: "160ms" }}>
          {board.map((item) => (
            <li key={item.id} className="mb-4 break-inside-avoid">
              <StoredImage itemId={item.id} alt={item.analysis?.description ?? item.title ?? "Moodboard image"} className="w-full" />
              {item.note ? <p className="mt-2 text-sm text-muted-foreground">{item.note}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">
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
