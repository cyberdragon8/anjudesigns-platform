import type { Metadata } from "next";
import { redirect } from "next/navigation";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Supplier Payments" };

// Supplier Payments is now a view of Finance's Money Out tab. Older links and bookmarks land there. Finance
// checks who may see trade cost, as this page did.
export default function SupplierPaymentsPage() {
  redirect("/finance?tab=money-out&view=supplier-payments");
}
