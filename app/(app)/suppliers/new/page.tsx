import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { requirePermission } from "@/lib/auth/session";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Add Supplier" };

export default async function NewSupplierPage() {
  await requirePermission("suppliers.manage");
  return (
    <>
      <PageHeader title="Add Supplier" intro="Start with the name and trade discount. Everything else can be added later." route="/suppliers/new" />
      <Panel className="rise max-w-[60rem]">
        <SupplierForm supplierId={null} initial={{ name: "", website: "", contactName: "", orderEmail: "", phone: "", accountNumber: "", defaultDiscount: "0", leadTimeDays: "", freightNote: "", notes: "", active: true }} />
      </Panel>
    </>
  );
}
