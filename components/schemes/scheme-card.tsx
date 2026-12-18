import Link from "next/link";
import type { ReactNode } from "react";
import { Pill } from "@/components/ui/panel";
import { formatMoney } from "@/lib/pricing/money";
import { stillWorking } from "@/lib/schemes/compare";
import type { SchemeView } from "@/lib/schemes/queries";
import { cn } from "@/lib/utils";
import { ChooseScheme, RenderAgain, SchemeProgress } from "./scheme-forms";

/** A status word laid over a picture, on its own light backing so it reads on any image. */
export function OverPicture({ children }: { children: ReactNode }) {
  return <span className="inline-flex rounded-full bg-card shadow-[var(--shadow-soft)]">{children}</span>;
}

export const schemeSettled = (status: SchemeView["status"]) => status === "ready" || status === "chosen" || status === "set_aside";

export const liveState = (scheme: SchemeView) => ({ status: scheme.status, progress: scheme.progress, rendering: scheme.render?.status === "generating" });

/** The render of a scheme, or where it is up to, with its status words over the top. */
export function SchemePicture({ scheme, size = "card" }: { scheme: SchemeView; size?: "card" | "page" }) {
  const working = stillWorking(liveState(scheme));
  const ready = scheme.render?.status === "ready";
  const stale = ready && scheme.render!.stale && schemeSettled(scheme.status);
  const placeholder =
    scheme.status === "failed" ? "Not made" : scheme.render?.status === "failed" ? "The render could not be made" : scheme.pieces.some((p) => p.product) ? "No render yet" : "Nothing to render yet";

  return (
    <div className={cn("relative w-full overflow-hidden bg-muted", size === "card" ? "aspect-[4/3]" : "aspect-[4/3] rounded-2xl shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]")}>
      {ready ? (
        // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
        <img src={`/api/renders/${scheme.render!.id}/image`} alt={`Render of the ${scheme.name} scheme`} className={cn("h-full w-full object-cover", stale && "opacity-80")} />
      ) : working ? null : (
        <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{placeholder}</div>
      )}
      {working ? (
        <div className={cn("absolute inset-0 flex p-4", ready ? "items-end justify-start" : "items-center justify-center bg-linear-to-br from-muted to-brand/10")}>
          <SchemeProgress schemeId={scheme.id} initial={liveState(scheme)} />
        </div>
      ) : null}
      <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
        {scheme.status === "chosen" ? (
          <OverPicture>
            <Pill tone="ink">Chosen</Pill>
          </OverPicture>
        ) : null}
        {scheme.status === "set_aside" ? (
          <OverPicture>
            <Pill>Set Aside</Pill>
          </OverPicture>
        ) : null}
        {scheme.status === "failed" ? (
          <OverPicture>
            <Pill tone="warn">Not Made</Pill>
          </OverPicture>
        ) : null}
        {stale ? (
          <OverPicture>
            <Pill tone="warn">Render Out of Date</Pill>
          </OverPicture>
        ) : null}
      </div>
      {stale && !working ? (
        <div className="absolute bottom-3 right-3">
          <RenderAgain projectId={scheme.projectId} schemeId={scheme.id} variant="default" />
        </div>
      ) : null}
    </div>
  );
}

/** A scheme's palette as one rounded strip of colour samples. */
export function PaletteStrip({ palette, className }: { palette: SchemeView["palette"]; className?: string }) {
  if (!palette.length) return null;
  return (
    <ul aria-label="Palette" className={cn("flex h-4 overflow-hidden rounded-full ring-1 ring-foreground/10", className)}>
      {palette.map((c) => (
        <li key={c.hex} title={c.name} className="flex-1" style={{ backgroundColor: c.hex }}>
          <span className="sr-only">{c.name}</span>
        </li>
      ))}
    </ul>
  );
}

// One scheme in a batch: its render first, then the direction, the pieces' pictures and the money.
export function SchemeCard({ scheme, budgetCents, gstInclusive }: { scheme: SchemeView; budgetCents: number | null; gstInclusive: boolean }) {
  const href = `/projects/${scheme.projectId}/schemes/${scheme.id}`;
  const over = budgetCents != null && scheme.totals.againstBudgetCents > budgetCents;
  const filled = scheme.pieces.filter((p) => p.product);
  const settled = schemeSettled(scheme.status);

  return (
    <article
      aria-label={`${scheme.name} scheme`}
      className={cn("flex flex-col overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]", scheme.status === "chosen" && "ring-2 ring-brand/50")}
    >
      <SchemePicture scheme={scheme} />
      <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
        <div>
          <h3 className="text-[1.65rem] leading-tight">{scheme.name}</h3>
          {scheme.description ? <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{scheme.description}</p> : null}
          {scheme.status === "failed" ? <p className="mt-2 text-sm font-medium text-destructive">{scheme.error}</p> : null}
        </div>

        <PaletteStrip palette={scheme.palette} />

        {filled.length ? (
          <ul aria-label="Pieces" className="grid grid-cols-4 gap-2">
            {filled.slice(0, 8).map((p) => (
              <li key={p.id} className="aspect-square overflow-hidden rounded-lg bg-white ring-1 ring-foreground/[0.06]">
                {p.product!.imageSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element -- supplier product picture
                  <img src={p.product!.imageSrc} alt={`${p.name}: ${p.product!.name}`} className="h-full w-full object-contain p-1" loading="lazy" />
                ) : (
                  <span className="flex h-full items-center justify-center p-1 text-center text-xs text-neutral-600">{p.name}</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}

        {settled ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-border/70 pt-4 text-sm">
            <dt className="text-muted-foreground">Client Price</dt>
            <dd className="text-right font-heading text-xl leading-none">{formatMoney(scheme.totals.sellCents)}</dd>
            <dt className="text-muted-foreground">Studio Margin</dt>
            <dd className="text-right">{formatMoney(scheme.totals.marginExGstCents)} before GST</dd>
            {budgetCents != null ? (
              <>
                <dt className="text-muted-foreground">Room Budget</dt>
                <dd className={over ? "text-right font-medium text-destructive" : "text-right"}>
                  {formatMoney(budgetCents)} {gstInclusive ? "inc" : "ex"} GST{over ? ", over" : ""}
                </dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Pieces</dt>
            <dd className="text-right">
              {filled.length} of {scheme.pieces.length}
            </dd>
          </dl>
        ) : null}

        {settled ? (
          <div className="mt-auto grid gap-2 pt-2">
            <ChooseScheme projectId={scheme.projectId} schemeId={scheme.id} chosen={scheme.status === "chosen"} className="w-full" />
            <Link href={href} className="inline-flex h-10 items-center justify-center rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:bg-muted hover:ring-foreground/30 pointer-coarse:h-11">
              Open and Fine Tune
            </Link>
          </div>
        ) : null}
      </div>
    </article>
  );
}
