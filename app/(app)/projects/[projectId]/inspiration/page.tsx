import type { Metadata } from "next";
import Link from "next/link";
import { AddInspiration } from "@/components/inspiration/add-inspiration";
import { BoardsList } from "@/components/inspiration/boards-list";
import { StoredImage, Swatches } from "@/components/inspiration/image";
import { PendingWatcher, RetryAnalysisButton } from "@/components/inspiration/item-form";
import { StyleProfileForm } from "@/components/inspiration/style-profile-form";
import { SectionHeader } from "@/components/shell/page-header";
import { emptyLine, imageGrid, imageTile, quiet, secondAction } from "@/components/projects/workspace/ui";
import { Panel, Pill } from "@/components/ui/panel";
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
    <ul className={cn(imageGrid, "gap-y-5 xl:grid-cols-5")}>
      {list.map((item) => (
        <li key={item.id}>
          <Link href={`${base}/${item.id}`} className="group block">
            <span className={cn(imageTile, "block transition-shadow duration-300 group-hover:shadow-[var(--shadow-lift)]")}>
              <StoredImage itemId={item.id} alt={item.analysis?.description ?? item.title ?? "Inspiration image"} className="aspect-[4/5] w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
            </span>
            <span className="mt-2 block truncate text-sm font-medium group-hover:underline group-hover:underline-offset-4">{item.title ?? sourceLabels[item.source]}</span>
            <span className={cn(quiet, "block truncate")}>
              {item.status === "pending" ? <Pill>Being looked at</Pill> : item.status === "failed" ? <Pill tone="warn">Could not be analysed</Pill> : (item.analysis?.styleTags.slice(0, 3).join(", ") ?? "")}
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
      <SectionHeader title="Inspiration" intro="Collect what the client loves, then turn it into a style profile that guides every selection." route="/projects/[projectId]/inspiration">
        <Link href={`/projects/${project.id}/moodboard${room ? `?room=${room.id}` : ""}`} className={secondAction}>
          View Moodboard
        </Link>
      </SectionHeader>

      {rooms.length ? (
        <nav aria-label="Show inspiration for" className="rise -mt-1 mb-5 max-w-full overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
          <div className="flex w-max items-center gap-x-4 text-sm">
            <span className="text-muted-foreground">Show</span>
            {[{ id: "", name: "Whole Project" }, ...rooms].map((r) => {
              const active = (room?.id ?? "") === r.id;
              return (
                <Link
                  key={r.id || "all"}
                  href={r.id ? `${base}?room=${r.id}` : base}
                  aria-current={active ? "page" : undefined}
                  className={cn("inline-flex h-11 items-center whitespace-nowrap transition-colors pointer-fine:h-8", active ? "font-medium text-foreground underline decoration-2 underline-offset-[6px]" : "text-muted-foreground hover:text-foreground")}
                >
                  {r.name}
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}

      {pending || failed ? (
        <p role="status" className="mb-5 rounded-xl bg-brand/10 px-4 py-2.5 text-sm leading-relaxed text-foreground">
          {pending ? `${pending === 1 ? "1 image is" : `${pending} images are`} being looked at. This page updates by itself. ` : ""}
          {failed ? (
            <>
              {failed === 1 ? "1 image" : `${failed} images`} could not be analysed. <RetryAnalysisButton projectId={project.id} />
            </>
          ) : null}
        </p>
      ) : null}

      <Panel className="rise" title="Add Inspiration">
        <AddInspiration key={room?.id ?? "project"} projectId={project.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} roomId={room?.id ?? ""} />
      </Panel>

      <section className="mt-8">
        <h2 className="mb-3 text-xl leading-tight">
          {room ? `${room.name} Inspiration` : "All Inspiration"} <span className="font-sans text-sm text-muted-foreground">({inspiration.length})</span>
        </h2>
        {inspiration.length ? <ItemGrid list={inspiration} base={base} /> : <p className={emptyLine}>Nothing here yet. Add a link, upload images, link a Pinterest board or describe a look above.</p>}
      </section>

      {photos.length ? (
        <section className="mt-8">
          <h2 className="mb-3 text-xl leading-tight">
            Room Photos <span className="font-sans text-sm text-muted-foreground">({photos.length})</span>
          </h2>
          <ItemGrid list={photos} base={base} />
        </section>
      ) : null}

      {boards.length ? (
        <Panel className="mt-8" title="Linked Pinterest Boards" flush>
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
        </Panel>
      ) : null}

      <Panel
        className="mt-8"
        title={`Style Profile for ${room ? room.name : "the Whole Project"}`}
        description={profile ? `Last saved ${formatTimestamp(profile.updatedAt)}.` : "No profile saved yet. Add some inspiration above, then draft one."}
      >
        {profile?.content.palette.length ? (
          <div className="mb-4">
            <Swatches palette={profile.content.palette} />
          </div>
        ) : null}
        {/* The key resets the form when switching between rooms. */}
        <StyleProfileForm key={room?.id ?? "project"} projectId={project.id} roomId={room?.id ?? ""} initial={profileToForm(profile?.content ?? null)} hasSaved={Boolean(profile)} />
      </Panel>
    </>
  );
}
