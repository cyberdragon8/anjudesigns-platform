"use client";

import { ArrowDownToLine, ArrowUpFromLine, BellRing, LayoutDashboard, Percent, Receipt, Scale, TrendingUp, Waves, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SectionTabs } from "@/components/section/section-tabs";
import { financeTabHref, financeTabs, tabFromHash, type FinanceTab, type FinanceTabKey } from "@/lib/finance/tabs";

// One tab bar for Finance, Cash Flow and Reminders, built on the shared SectionTabs.

const icons: Record<FinanceTabKey, LucideIcon> = {
  overview: LayoutDashboard,
  "profit-and-loss": Scale,
  margin: Percent,
  gst: Receipt,
  "money-in": ArrowDownToLine,
  "money-out": ArrowUpFromLine,
  trend: TrendingUp,
  "cash-flow": Waves,
  reminders: BellRing,
};

export function FinanceTabs({ current, keep = {}, sticky = true, className }: { current: FinanceTabKey; keep?: Record<string, string>; sticky?: boolean; className?: string }) {
  const router = useRouter();

  // Older links point at a section by its anchor, such as /finance#owed. Those sections are tabs now.
  useEffect(() => {
    if (current !== "overview" || !window.location.hash) return;
    const to = tabFromHash(window.location.hash);
    if (to && to.tab !== "overview") router.replace(financeTabHref(to.tab, keep, to.view), { scroll: false });
  }, [current, keep, router]);

  return (
    <SectionTabs
      label="Finance"
      current={current}
      sticky={sticky}
      className={className}
      items={financeTabs.map((tab) => {
        const Icon = icons[tab.key];
        return { key: tab.key, label: tab.label, href: tab.href ?? financeTabHref(tab.key as FinanceTab, keep), page: Boolean(tab.href), icon: <Icon /> };
      })}
    />
  );
}
