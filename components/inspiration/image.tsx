import { cn } from "@/lib/utils";

// Stored images are private, so they load through a signed-in route instead of a public address.
export function StoredImage({ itemId, alt, className }: { itemId: string; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
  return <img src={`/api/inspiration/${itemId}/image`} alt={alt} loading="lazy" decoding="async" className={cn("bg-muted object-cover", className)} />;
}

// A palette as round chips: the colour, its name and its hex code.
export function Swatches({ palette, size = "size-7" }: { palette: { hex: string; name: string }[]; size?: string }) {
  if (!palette.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {palette.map((c) => (
        <li key={c.hex + c.name} className="inline-flex items-center gap-2.5 rounded-full bg-card py-1 pl-1 pr-4 text-sm shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.07]">
          <span aria-hidden className={cn("inline-block shrink-0 rounded-full ring-1 ring-inset ring-foreground/10", size)} style={{ backgroundColor: c.hex }} />
          <span className="min-w-0">
            {c.name || c.hex}
            {c.name ? <span className="ml-1.5 text-muted-foreground">{c.hex}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
