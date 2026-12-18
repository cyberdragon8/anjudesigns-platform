import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ChangeOneItem, DeleteRender, NewVersion, RenderWatcher } from "@/components/renders/render-forms";
import { PageHeader } from "@/components/shell/page-header";
import { formatTimestamp } from "@/lib/format";
import { loadProject } from "@/lib/projects/load";
import { getRoom } from "@/lib/projects/queries";
import type { RenderReference } from "@/lib/db/schema";
import { getRender } from "@/lib/renders/generate";
import { RENDER_CAPTION } from "@/lib/renders/prompt";
import { loadSchedule } from "@/lib/selection/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Render" };

const baseText = { photo: "The Room as It Is Now", view: "View From the 3D Plan", none: "" };
const changeText = "Before the Change";
const refText = (r: RenderReference) => `${r.label}: ${r.productName}${r.supplierName ? ` from ${r.supplierName}` : ""}`;

export default async function RenderPage({ params }: { params: Promise<{ projectId: string; renderId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const { renderId } = await params;
  const render = z.uuid().safeParse(renderId).success ? await getRender(ctx.studio.id, renderId) : null;
  if (!render || render.projectId !== project.id) notFound();
  const room = await getRoom(ctx.studio.id, project.id, render.roomId);
  const list = `/projects/${project.id}/renders`;
  const selected = ((await loadSchedule(ctx.studio.id, project.id)).rooms.find((r) => r.id === render.roomId)?.slots ?? []).flatMap((slot) => {
    const chosen = slot.options.find((o) => o.selected);
    return chosen ? [{ slotId: slot.id, label: `${slot.name}: ${chosen.productName}` }] : [];
  });
  const isChange = Boolean(render.editOfPathname);
  const shown = render.references.filter((r) => r.used);
  const described = render.references.filter((r) => !r.used);

  return (
    <>
      {render.status === "generating" ? <RenderWatcher /> : null}
      <Link href={list} className="text-sm underline underline-offset-4">
        Renders
      </Link>
      <div className="mt-6">
        <PageHeader title={`${room?.name ?? "Room"} Render`} intro={`Made ${formatTimestamp(render.createdAt)}`} route="/projects/[projectId]/renders/[renderId]" />
      </div>

      {render.status === "generating" ? (
        <div role="status" className="max-w-xl border border-border bg-card p-8">
          <h2 className="text-3xl">Making Your Render</h2>
          <p className="mt-3 text-muted-foreground">This takes about a minute. The page updates by itself, and you can leave and come back.</p>
          <div className="mt-6 h-1 w-full overflow-hidden bg-muted">
            <div className="h-full w-1/3 animate-pulse bg-foreground" />
          </div>
        </div>
      ) : null}

      {render.status === "failed" ? (
        <div role="alert" className="mb-10 max-w-xl border border-border bg-card p-8">
          <h2 className="text-3xl">This Render Could Not Be Made</h2>
          <p className="mt-3">{render.error ?? "Something went wrong."}</p>
          <p className="mt-2 text-muted-foreground">Use Make Another Version below to try again.</p>
        </div>
      ) : null}

      {render.status === "ready" && !render.references.length ? (
        <div role="note" className="mb-8 max-w-3xl border-l-4 border-destructive bg-card p-5">
          <p className="font-medium">Nothing in this render is from your suppliers.</p>
          <p className="mt-1 text-muted-foreground">It was made before renders were limited to selected products, so the AI invented every piece. Delete it, choose a product for each item, then make a new render.</p>
        </div>
      ) : null}

      {render.status === "ready" ? (
        <>
          <div className={`grid gap-6 ${render.baseKind === "none" ? "" : "lg:grid-cols-2"}`}>
            {render.baseKind !== "none" ? (
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
                <img src={`/api/renders/${render.id}/image?which=base`} alt={isChange ? changeText : baseText[render.baseKind]} className="w-full bg-muted" />
                <figcaption className="mt-2 text-sm font-medium">{isChange ? changeText : baseText[render.baseKind]}</figcaption>
              </figure>
            ) : null}
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
              <img src={`/api/renders/${render.id}/image`} alt={`Render of ${room?.name ?? "the room"}`} className="w-full bg-muted" />
              <figcaption className="mt-2 text-sm">
                <span className="font-medium">Render.</span> <span className="text-muted-foreground">{RENDER_CAPTION}</span>
              </figcaption>
            </figure>
          </div>
          <p className="mt-4 text-sm">
            <a href={`/api/renders/${render.id}/image`} download={`${(room?.name ?? "room").replace(/\W+/g, "-")}-render.png`} className="underline underline-offset-4">
              Download the Render
            </a>
          </p>

          <section className="mt-12 max-w-3xl">
            <h2 className="text-2xl">What Went Into It</h2>
            <dl className="mt-3 grid gap-3 text-[15px]">
              {shown.length ? (
                <div>
                  <dt className="font-semibold">Products shown from their pictures</dt>
                  <dd>{shown.map(refText).join("; ")}</dd>
                </div>
              ) : null}
              {described.length ? (
                <div>
                  <dt className="font-semibold">Products described in words only, because no picture could be used</dt>
                  <dd>{described.map(refText).join("; ")}</dd>
                </div>
              ) : null}
              {!render.references.length ? (
                <div>
                  <dt className="font-semibold">Products</dt>
                  <dd>None. Nothing in this render is from your suppliers.</dd>
                </div>
              ) : null}
              {render.notes ? (
                <div>
                  <dt className="font-semibold">Your notes</dt>
                  <dd>{render.notes}</dd>
                </div>
              ) : null}
            </dl>
            {render.prompt ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm underline underline-offset-4">Show the Full Instruction Given to AI</summary>
                <p className="mt-3 whitespace-pre-line border border-border bg-card p-4 text-sm">{render.prompt}</p>
              </details>
            ) : null}
          </section>
        </>
      ) : null}

      {render.status === "ready" && selected.length ? (
        <section className="mt-14 border-t border-border pt-10">
          <h2 className="text-2xl">Change One Item</h2>
          <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">Swaps a single piece in this picture and leaves the rest as it is. Select the new product on the Selections page first, then choose the item here.</p>
          <ChangeOneItem projectId={project.id} renderId={render.id} items={selected} />
        </section>
      ) : null}

      {render.status !== "generating" && !isChange ? (
        <section className="mt-14 border-t border-border pt-10">
          <h2 className="text-2xl">Make Another Version</h2>
          <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">Uses the same starting image with the room&apos;s current selections and style profile. To swap a product, change the selection first, then make a new version.</p>
          <NewVersion projectId={project.id} renderId={render.id} />
          <div className="mt-10">
            <DeleteRender projectId={project.id} renderId={render.id} />
          </div>
        </section>
      ) : null}
      {render.status !== "generating" && isChange ? (
        <div className="mt-14 border-t border-border pt-8">
          <DeleteRender projectId={project.id} renderId={render.id} />
        </div>
      ) : null}
    </>
  );
}
