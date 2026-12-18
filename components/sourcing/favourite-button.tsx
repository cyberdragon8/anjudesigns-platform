"use client";

import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { setFavourite, setInCollection } from "@/app/(app)/catalogue/favourite-actions";
import { genericFailure } from "@/components/form/field";
import { cn } from "@/lib/utils";

/**
 * A star that adds a product to the studio's favourites, or takes it off. It shows the change at once and puts
 * it back if the server refuses.
 */
export function FavouriteButton({ productId, name, on: initial, variant = "icon", onChange }: { productId: string; name: string; on: boolean; variant?: "icon" | "button"; onChange?: (on: boolean) => void }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const next = !on;
    setOn(next);
    setBusy(true);
    const result = await setFavourite(productId, next).catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setOn(!next);
      return void toast.error(result?.formError ?? genericFailure);
    }
    toast.success(next ? "Added to Favourites" : "Removed from Favourites");
    onChange?.(next);
    router.refresh();
  }

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from Favourites` : `Add ${name} to Favourites`}
      title={on ? "Remove from Favourites" : "Add to Favourites"}
      disabled={busy}
      onClick={toggle}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        variant === "icon" ? "size-10 bg-card/95 shadow-[var(--shadow-soft)] ring-1 ring-foreground/10 hover:ring-foreground/30 pointer-coarse:size-11" : "h-10 bg-card px-5 ring-1 ring-foreground/12 hover:ring-foreground/30 pointer-coarse:h-11",
        on ? "text-ochre" : "text-foreground/70",
      )}
    >
      <Star aria-hidden className="size-4" strokeWidth={1.8} fill={on ? "currentColor" : "none"} />
      {variant === "button" ? (on ? "In Favourites" : "Add to Favourites") : null}
    </button>
  );
}

/** Tick boxes for the collections a product is in. Ticking one also stars the product. */
export function CollectionPicker({ productId, collections, memberOf }: { productId: string; collections: { id: string; name: string }[]; memberOf: string[] }) {
  const router = useRouter();
  const [inside, setInside] = useState(new Set(memberOf));
  if (!collections.length) return null;
  return (
    <fieldset>
      <legend className="text-sm font-medium">Collections</legend>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {collections.map((c) => (
          <li key={c.id}>
            <label className="flex min-h-11 items-center gap-2.5 text-sm pointer-fine:min-h-8">
              <input
                type="checkbox"
                className="size-5 accent-[var(--foreground)] pointer-fine:size-4"
                checked={inside.has(c.id)}
                onChange={async (e) => {
                  const next = e.target.checked;
                  setInside((s) => {
                    const copy = new Set(s);
                    if (next) copy.add(c.id);
                    else copy.delete(c.id);
                    return copy;
                  });
                  const result = await setInCollection(c.id, productId, next).catch(() => null);
                  if (!result?.ok) {
                    setInside((s) => {
                      const copy = new Set(s);
                      if (next) copy.delete(c.id);
                      else copy.add(c.id);
                      return copy;
                    });
                    return void toast.error(result?.formError ?? genericFailure);
                  }
                  toast.success(next ? `Added to ${c.name}` : `Removed from ${c.name}`);
                  router.refresh();
                }}
              />
              {c.name}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
