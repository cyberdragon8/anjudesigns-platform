import { Camera, FileText, HandCoins, Mail, MessageSquare, PenLine, Receipt, Ruler, Sparkles, ThumbsUp, Truck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Pill } from "@/components/ui/panel";
import type { InboxItem, InboxKind } from "@/lib/inbox/group";
import { cn } from "@/lib/utils";

export const inboxIcons: Record<InboxKind, LucideIcon> = {
  message: Mail,
  comment: MessageSquare,
  decision: ThumbsUp,
  signature: PenLine,
  supplier: Truck,
  render: Camera,
  scheme: Sparkles,
  plan: Ruler,
  document: FileText,
  invoice: Receipt,
  bill: HandCoins,
};

/** What kind of thing an item is, read out before its title. */
export const inboxKindLabels: Record<InboxKind, string> = {
  message: "Message",
  comment: "Comment",
  decision: "Decision",
  signature: "Signature",
  supplier: "Supplier",
  render: "Render",
  scheme: "Scheme",
  plan: "Floor Plan",
  document: "Document",
  invoice: "Invoice",
  bill: "Bill",
};

/**
 * One inbox item as a link straight to where it is dealt with: an icon for its kind, the title, one line of
 * detail, then the project and when. Used on the inbox page, the dashboard and in the bell's panel.
 */
export function InboxItemLink({ item, when, unread, compact, onNavigate }: { item: InboxItem; when: string; unread: boolean; compact?: boolean; onNavigate?: () => void }) {
  const Icon = inboxIcons[item.kind];
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className={cn(
        "group flex min-w-0 items-start gap-3.5 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
        compact ? "rounded-xl px-2.5 py-2.5" : "px-6 py-4 sm:px-8",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 flex shrink-0 items-center justify-center rounded-full",
          compact ? "size-8" : "size-10",
          item.problem ? "bg-destructive/10 text-destructive" : "bg-muted text-foreground/70 group-hover:bg-card",
        )}
      >
        <Icon className={compact ? "size-4" : "size-[18px]"} strokeWidth={1.7} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="sr-only">{inboxKindLabels[item.kind]}: </span>
          <span className={cn("font-medium leading-snug text-foreground", compact ? "text-[14px]" : "text-[15px]")}>{item.title}</span>
          {unread ? <Pill tone="brand">New</Pill> : null}
        </span>
        <span className={cn("mt-0.5 block text-muted-foreground", compact ? "line-clamp-2 text-[13px] leading-snug" : "truncate text-[14px]")}>{item.detail}</span>
        <span className={cn("mt-1 block text-muted-foreground/80", compact ? "text-xs" : "text-[13px]")}>
          {item.projectName}, {when}
        </span>
      </span>
    </Link>
  );
}
