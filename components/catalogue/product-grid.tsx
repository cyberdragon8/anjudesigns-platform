"use client";

import { Eye } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FavouriteButton } from "@/components/sourcing/favourite-button";
import { Pill } from "@/components/ui/panel";
import { QuickViewPanel } from "./quick-view";

export type CatalogueCard = {
  id: string;
  name: string;
  image: string | null;
  /** Supplier and type, for the small line under the name. */
  detail: string;
  /** "W 200 x D 95 x H 75 cm", or null when no size is on file. */
  size: string | null;
  /** "$520" or "From $520", or null with no price yet. */
  price: string | null;
  /** Studio only. */
  cost: string | null;
  margin: string | null;
  /** Starred by the studio. */
  favourite: boolean;
};

/** The catalogue's product cards. Each opens its product page, and a Quick View button opens a slide-over with Add to Room. */
export function ProductGrid({ cards, canAddToRoom }: { cards: CatalogueCard[]; canAddToRoom: boolean }) {
  const [open, setOpen] = useState<CatalogueCard | null>(null);
  return (
    <>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
        {cards.map((p) => (
          <li key={p.id} className="group/card relative flex flex-col">
            <Link href={`/catalogue/${p.id}`} className="group flex w-full flex-1 flex-col rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              <span className="block overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] transition duration-500 group-hover:-translate-y-1 group-hover:shadow-[0_18px_40px_-20px_rgb(20_19_17/0.35)]">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
                  <img src={p.image} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-square w-full object-contain p-4" />
                ) : (
                  <span className="flex aspect-square w-full items-center justify-center bg-muted text-sm text-muted-foreground">No image</span>
                )}
              </span>
              <span className="mt-3 line-clamp-2 min-h-[2.6em] text-[15px] font-medium leading-[1.3] group-hover:underline group-hover:underline-offset-4">{p.name}</span>
              <span className="mt-1 block truncate text-[13px] text-muted-foreground">{p.detail}</span>
              {p.size ? <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{p.size}</span> : null}
              <span className="mt-auto block pt-3">
                {p.price ? (
                  <span className="block">
                    <span className="font-heading text-[1.4rem] leading-none">{p.price}</span>{" "}
                    <span className="text-xs text-muted-foreground">retail</span>
                  </span>
                ) : (
                  <span className="block text-sm text-muted-foreground">No price yet</span>
                )}
                {p.cost || p.margin ? (
                  <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
                    {p.cost ? <span>{p.cost}</span> : null}
                    {p.margin ? <Pill tone="brand">{p.margin}</Pill> : null}
                  </span>
                ) : null}
              </span>
            </Link>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Quick View for ${p.name}`}
              title="Quick View"
              onClick={() => setOpen(p)}
              className="absolute right-2.5 top-2.5 inline-flex h-10 items-center gap-1.5 rounded-full bg-card/95 px-3.5 text-xs font-medium text-foreground shadow-[var(--shadow-soft)] ring-1 ring-foreground/10 backdrop-blur transition-opacity hover:ring-foreground/30 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:opacity-0 pointer-fine:group-hover/card:opacity-100 pointer-fine:group-focus-within/card:opacity-100 pointer-coarse:h-11 pointer-coarse:px-4"
            >
              <Eye aria-hidden className="size-3.5" />
              Quick View
            </button>
            <span className="absolute left-2.5 top-2.5">
              <FavouriteButton productId={p.id} name={p.name} on={p.favourite} />
            </span>
            <Link href={`/catalogue/similar?product=${p.id}`} aria-label={`Find similar to ${p.name}`} className="mt-2 inline-flex min-h-11 items-center self-start text-[13px] underline underline-offset-4 pointer-fine:min-h-0">
              Find Similar
            </Link>
          </li>
        ))}
      </ul>
      <QuickViewPanel card={open} canAddToRoom={canAddToRoom} onClose={() => setOpen(null)} />
    </>
  );
}
