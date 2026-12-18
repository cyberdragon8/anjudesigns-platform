// A studio's finance settings, with the defaults used until it saves its own. Pure, so pages and tests share it.

export type FinanceSettings = {
  gstRegistered: boolean;
  basPeriod: "quarterly" | "monthly";
  paymentTermsDays: number;
  depositPercentBps: number;
  financialYearStartMonth: number;
  saved: boolean;
};

export const defaultFinanceSettings: FinanceSettings = { gstRegistered: true, basPeriod: "quarterly", paymentTermsDays: 14, depositPercentBps: 5000, financialYearStartMonth: 7, saved: false };

// Reads a stored row, falling back to the defaults for anything missing or out of range.
export function financeSettingsFrom(row: { gstRegistered: boolean; basPeriod: string; paymentTermsDays: number; depositPercentBps: number; financialYearStartMonth: number } | null | undefined): FinanceSettings {
  if (!row) return defaultFinanceSettings;
  const d = defaultFinanceSettings;
  return {
    gstRegistered: row.gstRegistered,
    basPeriod: row.basPeriod === "monthly" ? "monthly" : "quarterly",
    paymentTermsDays: Number.isInteger(row.paymentTermsDays) && row.paymentTermsDays >= 0 && row.paymentTermsDays <= 120 ? row.paymentTermsDays : d.paymentTermsDays,
    depositPercentBps: Number.isInteger(row.depositPercentBps) && row.depositPercentBps > 0 && row.depositPercentBps <= 10_000 ? row.depositPercentBps : d.depositPercentBps,
    financialYearStartMonth: Number.isInteger(row.financialYearStartMonth) && row.financialYearStartMonth >= 1 && row.financialYearStartMonth <= 12 ? row.financialYearStartMonth : d.financialYearStartMonth,
    saved: true,
  };
}

// "50" for 5000 basis points, "12.5" for 1250. For form fields and the deposit default.
export const percentText = (bps: number) => String(Number((bps / 100).toFixed(2)));

export const monthOptions = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((label, i) => ({ value: String(i + 1), label }));
