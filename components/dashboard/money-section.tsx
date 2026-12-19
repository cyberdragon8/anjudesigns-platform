import type { MoneyLine, Tile } from "@/lib/dashboard/insights";
import type { NextFourWeeks } from "@/lib/finance/cashflow";
import { CashCard, KeyFigures, MoneyListCard } from "./cards";
import { DashCard, Quiet, QuietLink } from "./parts";

// Money: this month's money in, money out, margin and what clients owe, each against the same days last month
// with its twelve month line; the cash expected over the next four weeks; then who owes the studio and the
// supplier bills to pay. Only for people who may see Finance.

const order = ["invoiced", "billed", "margin", "owed"];

export function MoneySection({ tiles, cash, owed, toPay }: { tiles: Tile[]; cash: NextFourWeeks | null; owed: MoneyLine[]; toPay: MoneyLine[] }) {
  const money = order.flatMap((key) => tiles.filter((t) => t.key === key));
  return (
    <div data-guide="dashboard.money" className="grid gap-5">
      <KeyFigures tiles={money} title="This Month" label="This month's money" action={<QuietLink href="/finance">Open Finance</QuietLink>} />
      {cash ? (
        <CashCard cash={cash} />
      ) : (
        <DashCard title="Next Four Weeks" action={<QuietLink href="/finance/cash-flow">Open Cash Flow</QuietLink>}>
          <Quiet>The cash forecast could not be read just now. Open Cash Flow to see it.</Quiet>
        </DashCard>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <MoneyListCard title="Owed to You" label="Owed to you" lines={owed} empty="No client owes you anything right now." href="/finance" linkLabel="Open Finance" />
        <MoneyListCard title="Bills to Pay" label="Bills to pay" lines={toPay} empty="No supplier bills overdue or due in the next 14 days." href="/finance" linkLabel="Open Finance" />
      </div>
    </div>
  );
}
