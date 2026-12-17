import Link from "next/link";
import { formatMoney } from "@/lib/pricing/money";
import type { SchemeView } from "@/lib/schemes/queries";
import { ChooseScheme } from "./scheme-forms";

// One scheme in the side by side comparison: render, direction, the pieces' pictures and the money.
export function SchemeCard({ scheme, budgetCents, gstInclusive }: { scheme: SchemeView; budgetCents: number | null; gstInclusive: boolean }) {
  const href = `/projects/${scheme.projectId}/schemes/${scheme.id}`;
  const busy = scheme.status === "proposing";
  const over = budgetCents != null && scheme.totals.againstBudgetCents > budgetCents;
  const filled = scheme.pieces.filter((p) => p.product);

  return (
    <article aria-label={`${scheme.name} scheme`} className="flex flex-col border border-border bg-card">
      <div className="aspect-[4/3] w-full bg-muted">
        {scheme.render?.status === "ready" ? (
          // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
          <img src={`/api/renders/${scheme.render.id}/image`} alt={`Render of the ${scheme.name} scheme`} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
            {busy ? "Choosing products from your suppliers" : scheme.status === "failed" ? "Not made" : scheme.render?.status === "generating" ? "Rendering" : "No render yet"}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-2xl">{busy ? "Proposing" : scheme.name}</h3>
            {scheme.status === "chosen" ? <span className="text-sm font-medium">Chosen</span> : null}
          </div>
          {scheme.description ? <p className="mt-2 text-sm text-muted-foreground">{scheme.description}</p> : null}
          {scheme.status === "failed" ? <p className="mt-2 text-sm font-medium text-destructive">{scheme.error}</p> : null}
        </div>

        {scheme.palette.length ? (
          <ul aria-label="Palette" className="flex gap-1.5">
            {scheme.palette.map((c) => (
              <li key={c.hex} title={c.name} className="h-6 w-10 border border-border" style={{ backgroundColor: c.hex }}>
                <span className="sr-only">{c.name}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {filled.length ? (
          <ul aria-label="Pieces" className="grid grid-cols-4 gap-2">
            {filled.slice(0, 8).map((p) => (
              <li key={p.id} className="aspect-square overflow-hidden border border-border bg-white">
                {p.product!.imageSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element -- supplier product picture
                  <img src={p.product!.imageSrc} alt={`${p.name}: ${p.product!.name}`} className="h-full w-full object-contain" loading="lazy" />
                ) : (
                  <span className="flex h-full items-center justify-center p-1 text-center text-xs">{p.name}</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}

        {scheme.status !== "proposing" && scheme.status !== "failed" ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Client Price</dt>
            <dd className="text-right font-medium">{formatMoney(scheme.totals.sellCents)}</dd>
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

        <div className="mt-auto flex flex-wrap items-center gap-4 pt-2">
          {scheme.status === "ready" || scheme.status === "chosen" || scheme.status === "set_aside" ? (
            <>
              <ChooseScheme projectId={scheme.projectId} schemeId={scheme.id} chosen={scheme.status === "chosen"} />
              <Link href={href} className="text-sm underline underline-offset-4">
                Open and Fine Tune
              </Link>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}
