import { formatMoney } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";

export type BudgetUse = { text: string; share: number | null; over: boolean };

// Selected spend against a budget, as one line of words and a share for the bar.
export function budgetUse(selectedCents: number, budgetCents: number | null, of: "room" | "project" = "room"): BudgetUse {
  if (budgetCents == null) return { text: `${formatMoney(selectedCents)} selected, no ${of} budget`, share: null, over: false };
  const over = selectedCents > budgetCents;
  const share = budgetCents > 0 ? Math.min(100, Math.round((selectedCents / budgetCents) * 100)) : over ? 100 : 0;
  return {
    text: over ? `${formatMoney(selectedCents)} selected, ${formatMoney(selectedCents - budgetCents)} over the ${formatMoney(budgetCents)} budget` : `${formatMoney(selectedCents)} selected of ${formatMoney(budgetCents)}`,
    share,
    over,
  };
}

// A thin bar showing how much of a budget is used. Over budget shows in the destructive colour, with the words saying by how much.
export function BudgetBar({ use, className, barClassName }: { use: BudgetUse; className?: string; barClassName?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <p className={cn("text-sm", use.over ? "font-medium text-destructive" : "text-muted-foreground")}>{use.text}</p>
      {use.share != null ? (
        <span aria-hidden className={cn("block h-1.5 w-full overflow-hidden rounded-full bg-muted", barClassName)}>
          <span className={cn("block h-full rounded-full", use.over ? "bg-destructive" : "bg-foreground")} style={{ width: `${use.share}%` }} />
        </span>
      ) : null}
    </div>
  );
}
