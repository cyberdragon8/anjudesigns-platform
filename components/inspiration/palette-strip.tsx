import { titleCase } from "@/lib/inspiration/display";
import { cn } from "@/lib/utils";

const isHex = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value);

/**
 * A palette as one strip of colour, the swatches flush together, with each colour's name under it. The hex code
 * shows on hover and is read out. Used by the style profile and by each inspiration picture, so they match.
 */
export function PaletteStrip({ palette, className, height = "h-20" }: { palette: { hex: string; name: string }[]; className?: string; height?: string }) {
  const colours = palette.filter((c) => isHex(c.hex));
  if (!colours.length) return null;
  return (
    <div className={className}>
      <ul aria-label="Palette" className={cn("flex overflow-hidden rounded-[3px] ring-1 ring-foreground/10", height)}>
        {colours.map((c, i) => (
          <li key={`${c.hex}-${i}`} title={c.hex} className="min-w-0 flex-1" style={{ backgroundColor: c.hex }}>
            <span className="sr-only">
              {c.name ? titleCase(c.name) : "Unnamed"}, {c.hex}
            </span>
          </li>
        ))}
      </ul>
      <div aria-hidden className="mt-1 flex">
        {colours.map((c, i) => (
          <span key={`${c.hex}-${i}`} title={c.hex} className="min-w-0 flex-1 truncate pr-1 text-[11.5px] leading-tight text-muted-foreground">
            {c.name ? titleCase(c.name) : c.hex}
          </span>
        ))}
      </div>
    </div>
  );
}
