import { cn } from "@/lib/utils";

/**
 * A finish shown as a swatch: its picture when there is one, otherwise a chip of its colour, otherwise a plain
 * tile with the kind written on it. Decorative, so the name beside it carries the meaning.
 */
export function Swatch({ colourHex, imageSrc, label, className }: { colourHex: string | null; imageSrc: string | null; label?: string; className?: string }) {
  if (imageSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route, or the supplier's picture
      <img src={imageSrc} alt="" referrerPolicy="no-referrer" loading="lazy" className={cn("block aspect-square w-full bg-muted object-cover", className)} />
    );
  }
  if (colourHex) return <span aria-hidden className={cn("block aspect-square w-full ring-1 ring-inset ring-foreground/10", className)} style={{ backgroundColor: colourHex }} />;
  return (
    <span aria-hidden className={cn("flex aspect-square w-full items-center justify-center bg-[repeating-linear-gradient(135deg,var(--muted),var(--muted)_8px,var(--background)_8px,var(--background)_16px)] text-xs font-medium text-muted-foreground", className)}>
      {label}
    </span>
  );
}
