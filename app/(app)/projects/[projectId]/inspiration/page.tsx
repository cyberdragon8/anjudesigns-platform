import type { Metadata } from "next";
import Link from "next/link";
import { AddInspiration } from "@/components/inspiration/add-inspiration";
import { BoardsList } from "@/components/inspiration/boards-list";
import { StoredImage, Swatches } from "@/components/inspiration/image";
import { PendingWatcher, RetryAnalysisButton } from "@/components/inspiration/item-form";
import { StyleProfileForm } from "@/components/inspiration/style-profile-form";
import { PageHeader } from "@/components/shell/page-header";
import { formatTimestamp } from "@/lib/format";
import { getStyleProfile, listBoards, listInspiration } from "@/lib/inspiration/queries";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { profileToForm, sourceLabels } from "@/lib/validation/inspiration";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Inspiration" };

type Item = Awaited<ReturnType<typeof listInspiration>>[number];

function ItemGrid({ list, base }: { list: Item[]; base: string }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {list.map((item) => (
        <li key={item.id}>
          <Link href={`${base}/${item.id}`} className="group block">
            <StoredImage itemId={item.id} alt={item.analysis?.description ?? item.title ?? "Inspiration image"} className="aspect-[4/5] w-full transition-opacity group-hover:opacity-90" />
            <span className="mt-2 block truncate text-sm font-medium group-hover:underline group-hover:underline-offset-4">{item.title ?? sourceLabels[item.source]}</span>
            <span className="block truncate text-sm text-muted-foreground">
              {item.status === "pending" ? "Being looked at" : item.status === "failed" ? "Could not be analysed" : (item.analysis?.styleTags.slice(0, 3).join(", ") ?? "")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function InspirationPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ room?: string }> }) {
  const { ctx, project } = await loadProject(params);
  const rooms = await listRooms(ctx.studio.id, project.id);
  const requested = (await searchParams).room;
  const room = rooms.find((r) => r.id === requested) ?? null;
  const [items, boards, profile] = await Promise.all([listInspiration(ctx.studio.id, project.id), listBoards(ctx.studio.id, project.id), getStyleProfile(ctx.studio.id, project.id, room?.id ?? null)]);

  const visible = room ? items.filter((i) => i.roomId === room.id) : items;
  const inspiration = visible.filter((i) => i.source !== "photo");
  const photos = visible.filter((i) => i.source === "photo");
  const pending = items.filter((i) => i.status === "pending").length;
  const failed = items.filter((i) => i.status === "failed").length;
  const roomName = (id: string | null) => rooms.find((r) => r.id === id)?.name ?? "Whole Project";
  const base = `/projects/${project.id}/inspiration`;

  return (
    <>
      {pending ? <PendingWatcher /> : null}
      <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="Inspiration" intro="Collect what the client loves, then turn it into a style profile that guides every selection." route="/projects/[projectId]/inspiration">
          <Link href={`/projects/${project.id}/moodboard${room ? `?room=${room.id}` : ""}`} className="bg-primary px-4 py-2 text-primary-foreground">
            View Moodboard
          </Link>
        </PageHeader>
      </div>

      <nav aria-label="Show inspiration for" className="rise -mt-4 mb-10 flex gap-1 overflow-x-auto border-b border-border">
        {[{ id: "", name: "Whole Project" }, ...rooms].map((r) => {
          const active = (room?.id ?? "") === r.id;
          return (
            <Link key={r.id || "all"} href={r.id ? `${base}?room=${r.id}` : base} aria-current={active ? "page" : undefined} className={cn("-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm", active ? "border-foreground font-semibold" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {r.name}
            </Link>
          );
        })}
      </nav>

      {pending || failed ? (
        <p role="status" className="mb-8 border-l-2 border-brand bg-card p-4 text-sm">
          {pending ? `${pending === 1 ? "1 image is" : `${pending} images are`} being looked at. This page updates by itself. ` : ""}
          {failed ? (
            <>
              {failed === 1 ? "1 image" : `${failed} images`} could not be analysed. <RetryAnalysisButton projectId={project.id} />
            </>
          ) : null}
        </p>
      ) : null}

      <section>
        <h2 className="text-2xl">Style Profile for {room ? room.name : "the Whole Project"}</h2>
        <p className="mb-6 mt-2 max-w-3xl text-muted-foreground">
          {profile ? `Last saved ${formatTimestamp(profile.updatedAt)}.` : "No profile saved yet. Add some inspiration below, then draft one."}
        </p>
        {profile?.content.palette.length ? (
          <div className="mb-6">
            <Swatches palette={profile.content.palette} />
          </div>
        ) : null}
        {/* The key resets the form when switching between rooms. */}
        <StyleProfileForm key={room?.id ?? "project"} projectId={project.id} roomId={room?.id ?? ""} initial={profileToForm(profile?.content ?? null)} hasSaved={Boolean(profile)} />
      </section>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="mb-6 text-2xl">Add Inspiration</h2>
        <AddInspiration key={room?.id ?? "project"} projectId={project.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} roomId={room?.id ?? ""} />
      </section>

      {boards.length ? (
        <section className="mt-16">
          <h2 className="mb-4 text-2xl">Linked Pinterest Boards</h2>
          <BoardsList
            projectId={project.id}
            boards={boards.map((b) => ({
              id: b.id,
              title: b.title ?? `${b.username} / ${b.boardSlug}`,
              url: b.url,
              scope: roomName(b.roomId),
              status: b.lastSyncedAt ? `Last checked ${formatTimestamp(b.lastSyncedAt)}` : "Not checked yet",
              error: b.lastSyncError,
            }))}
          />
        </section>
      ) : null}

      <section className="mt-16">
        <h2 className="mb-4 text-2xl">
          {room ? `${room.name} Inspiration` : "All Inspiration"} <span className="font-sans text-base text-muted-foreground">({inspiration.length})</span>
        </h2>
        {inspiration.length ? <ItemGrid list={inspiration} base={base} /> : <p className="text-muted-foreground">Nothing here yet. Add a link, upload images, link a Pinterest board or describe a look above.</p>}
      </section>

      {photos.length ? (
        <section className="mt-16">
          <h2 className="mb-4 text-2xl">
            Room Photos <span className="font-sans text-base text-muted-foreground">({photos.length})</span>
          </h2>
          <ItemGrid list={photos} base={base} />
        </section>
      ) : null}
    </>
  );
}
