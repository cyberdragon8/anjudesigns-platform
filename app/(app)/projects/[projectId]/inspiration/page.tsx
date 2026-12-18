import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import Link from "next/link";
import { AddInspiration } from "@/components/inspiration/add-inspiration";
import { BoardsList } from "@/components/inspiration/boards-list";
import { StoredImage, Swatches } from "@/components/inspiration/image";
import { PendingWatcher, RetryAnalysisButton } from "@/components/inspiration/item-form";
import { StyleProfileForm } from "@/components/inspiration/style-profile-form";
import { PageHeader } from "@/components/shell/page-header";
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
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
      {list.map((item) => (
        <li key={item.id}>
          <Link href={`${base}/${item.id}`} className="group block">
            <span className="block overflow-hidden rounded-2xl bg-muted shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] transition-shadow duration-300 group-hover:shadow-[var(--shadow-lift)]">
              <StoredImage itemId={item.id} alt={item.analysis?.description ?? item.title ?? "Inspiration image"} className="aspect-[4/5] w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
            </span>
            <span className="mt-3 block truncate font-medium group-hover:underline group-hover:underline-offset-4">{item.title ?? sourceLabels[item.source]}</span>
            <span className="mt-0.5 block truncate text-sm text-muted-foreground">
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
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Inspiration" }]} />
      <div>
        <PageHeader title="Inspiration" intro="Collect what the client loves, then turn it into a style profile that guides every selection." route="/projects/[projectId]/inspiration">
          <Link href={`/projects/${project.id}/moodboard${room ? `?room=${room.id}` : ""}`} className="inline-flex h-10 items-center rounded-full bg-foreground px-5 font-medium text-background transition-opacity hover:opacity-90">
            View Moodboard
          </Link>
        </PageHeader>
      </div>

      <nav aria-label="Show inspiration for" className="rise -mt-4 mb-10 w-fit max-w-full overflow-x-auto overscroll-x-contain rounded-full bg-card p-1 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] [scrollbar-width:none]">
        <div className="flex w-max gap-1">
          {[{ id: "", name: "Whole Project" }, ...rooms].map((r) => {
            const active = (room?.id ?? "") === r.id;
            return (
              <Link
                key={r.id || "all"}
                href={r.id ? `${base}?room=${r.id}` : base}
                aria-current={active ? "page" : undefined}
                className={cn("inline-flex h-11 items-center whitespace-nowrap rounded-full px-4 text-sm transition-colors pointer-fine:h-10", active ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
              >
                {r.name}
              </Link>
            );
          })}
        </div>
      </nav>

      {pending || failed ? (
        <p role="status" className="mb-8 rounded-2xl bg-brand/10 px-5 py-4 text-sm leading-relaxed text-foreground">
          {pending ? `${pending === 1 ? "1 image is" : `${pending} images are`} being looked at. This page updates by itself. ` : ""}
          {failed ? (
            <>
              {failed === 1 ? "1 image" : `${failed} images`} could not be analysed. <RetryAnalysisButton projectId={project.id} />
            </>
          ) : null}
        </p>
      ) : null}

      <Panel
        className="rise"
        title={`Style Profile for ${room ? room.name : "the Whole Project"}`}
        description={profile ? `Last saved ${formatTimestamp(profile.updatedAt)}.` : "No profile saved yet. Add some inspiration below, then draft one."}
      >
        {profile?.content.palette.length ? (
          <div className="mb-7">
            <Swatches palette={profile.content.palette} />
          </div>
        ) : null}
        {/* The key resets the form when switching between rooms. */}
        <StyleProfileForm key={room?.id ?? "project"} projectId={project.id} roomId={room?.id ?? ""} initial={profileToForm(profile?.content ?? null)} hasSaved={Boolean(profile)} />
      </Panel>

      <Panel className="mt-6" title="Add Inspiration">
        <AddInspiration key={room?.id ?? "project"} projectId={project.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} roomId={room?.id ?? ""} />
      </Panel>

      {boards.length ? (
        <Panel className="mt-6" title="Linked Pinterest Boards" flush>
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

      <section className="mt-16">
        <h2 className="mb-6 text-[2rem] leading-tight">
          {room ? `${room.name} Inspiration` : "All Inspiration"} <span className="font-sans text-base text-muted-foreground">({inspiration.length})</span>
        </h2>
        {inspiration.length ? (
          <ItemGrid list={inspiration} base={base} />
        ) : (
          <p className="rounded-2xl border border-dashed border-foreground/15 bg-background/60 px-6 py-8 text-muted-foreground sm:px-8">Nothing here yet. Add a link, upload images, link a Pinterest board or describe a look above.</p>
        )}
      </section>

      {photos.length ? (
        <section className="mt-16">
          <h2 className="mb-6 text-[2rem] leading-tight">
            Room Photos <span className="font-sans text-base text-muted-foreground">({photos.length})</span>
          </h2>
          <ItemGrid list={photos} base={base} />
        </section>
      ) : null}
    </>
  );
}
