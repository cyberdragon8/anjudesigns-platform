import type { CSSProperties, ReactNode } from "react";
import { BOARD_WIDTH, boardHeight, inkFor, textSize, type BoardDoc, type MoodboardItem } from "@/lib/moodboards/layout";
import { cn } from "@/lib/utils";

// Where a picture on the board loads from, by its refId. Null when it can no longer be shown.
export type BoardImages = Record<string, string | null>;

// Percentages of the board, so the same board scales to any width.
export function itemBox(item: MoodboardItem, height: number): CSSProperties {
  return {
    left: `${(item.x / BOARD_WIDTH) * 100}%`,
    top: `${(item.y / height) * 100}%`,
    width: `${(item.w / BOARD_WIDTH) * 100}%`,
    height: `${(item.h / height) * 100}%`,
    transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined,
    zIndex: item.z + 1,
  };
}

// Board units to a size that follows the board's width. The board is a size container.
const unitsToCqw = (units: number) => `${units / 10}cqw`;

export function BoardItemContent({ item, images, background }: { item: MoodboardItem; images: BoardImages; background: string }) {
  if (item.kind === "inspiration" || item.kind === "product") {
    const src = item.refId ? images[item.refId] : null;
    if (!src) return <span className="flex size-full items-center justify-center bg-black/5 p-2 text-center text-[1.2cqw] text-black/50">Image unavailable</span>;
    // eslint-disable-next-line @next/next/no-img-element -- private files served by our own routes
    return <img src={src} alt="" draggable={false} className={cn("pointer-events-none size-full select-none", item.kind === "product" ? "bg-white object-contain p-[4%]" : "object-cover")} />;
  }
  if (item.kind === "swatch") {
    return (
      <span className="flex size-full flex-col overflow-hidden bg-white shadow-[0_1px_3px_rgb(0_0_0/0.12)]">
        <span className="min-h-0 flex-1" style={{ backgroundColor: item.colour ?? "#cccccc" }} />
        {item.text ? (
          <span className="truncate px-[6%] py-[4%] text-[#1a1714]" style={{ fontSize: unitsToCqw(Math.max(9, Math.min(16, item.h * 0.12))) }}>
            {item.text}
          </span>
        ) : null}
      </span>
    );
  }
  return (
    <span className="block size-full overflow-hidden font-heading leading-[1.2] whitespace-pre-wrap" style={{ fontSize: unitsToCqw(textSize(item)), color: item.colour ?? inkFor(background) }}>
      {item.text || " "}
    </span>
  );
}

// A read only board, scaled to fit its container. Used in presentations and anywhere a finished board is shown.
export function BoardView({ doc, images, label, className, children }: { doc: BoardDoc; images: BoardImages; label: string; className?: string; children?: ReactNode }) {
  const height = boardHeight(doc.aspect);
  return (
    <div role="img" aria-label={label} className={cn("relative w-full overflow-hidden rounded-2xl shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] [container-type:inline-size]", className)} style={{ aspectRatio: `${BOARD_WIDTH} / ${height}`, backgroundColor: doc.background }}>
      {[...doc.items]
        .sort((a, b) => a.z - b.z)
        .map((item) => (
          <div key={item.id} className="absolute" style={itemBox(item, height)}>
            <BoardItemContent item={item} images={images} background={doc.background} />
          </div>
        ))}
      {children}
    </div>
  );
}
