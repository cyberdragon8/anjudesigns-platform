// The columns a schedule table can show. Pure data, shared by the page, saved views and exports.

export type ColumnKey = "image" | "item" | "options" | "qty" | "price" | "cost" | "margin" | "status";

export type ColumnDef = {
  key: ColumnKey;
  label: string;
  // Width in the table, in rem. The Item column has none and takes what is left.
  width: number | null;
  align?: "right" | "center";
  // Only for people who may see trade cost and margin.
  costOnly?: boolean;
  // The heading is read out but not shown, for a column whose content explains itself.
  hideLabel?: boolean;
};

export const columnDefs: Record<ColumnKey, ColumnDef> = {
  image: { key: "image", label: "Picture", width: 3.75, hideLabel: true },
  item: { key: "item", label: "Item", width: null },
  options: { key: "options", label: "Options", width: 3.75, align: "center" },
  qty: { key: "qty", label: "Qty", width: 4, align: "center" },
  price: { key: "price", label: "Client Price", width: 6.5, align: "right" },
  cost: { key: "cost", label: "Cost", width: 5.5, align: "right", costOnly: true },
  margin: { key: "margin", label: "Margin", width: 5.5, align: "right", costOnly: true },
  status: { key: "status", label: "Status", width: 6.5 },
};

export const scheduleColumns: ColumnKey[] = ["image", "item", "options", "qty", "price", "cost", "margin", "status"];

export const visibleColumns = (keys: ColumnKey[], canSeeCosts: boolean): ColumnDef[] => keys.map((k) => columnDefs[k]).filter((c) => canSeeCosts || !c.costOnly);
