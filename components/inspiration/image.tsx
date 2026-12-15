import { cn } from "@/lib/utils";

// Stored images are private, so they load through a signed-in route instead of a public address.
export function StoredImage({ itemId, alt, className }: { itemId: string; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
  return <img src={`/api/inspiration/${itemId}/image`} alt={alt} loading="lazy" decoding="async" className={cn("bg-muted object-cover", className)} />;
}

export function Swatches({ palette, size = "size-8" }: { palette: { hex: string; name: string }[]; size?: string }) {
  if (!palette.length) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2">
      {palette.map((c) => (
        <li key={c.hex + c.name} className="flex items-center gap-2 text-sm">
          <span aria-hidden className={cn("inline-block border border-border", size)} style={{ backgroundColor: c.hex }} />
          <span>
            {c.name || c.hex}
            {c.name ? <span className="ml-1.5 text-muted-foreground">{c.hex}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
