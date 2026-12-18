import type { Metadata } from "next";
import Link from "next/link";
import { CsvImport } from "@/components/catalogue/csv-import";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { csvTemplate } from "@/lib/catalogue/csv";
import { listSuppliers } from "@/lib/catalogue/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Import a Price List" };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ supplier?: string }> }) {
  const ctx = await requirePermission("suppliers.manage");
  const suppliers = (await listSuppliers(ctx.studio.id)).map((s) => ({ id: s.supplier.id, name: s.supplier.name }));
  const requested = (await searchParams).supplier;
  return (
    <>
      <PageHeader title="Import a Price List" intro="Upload a supplier's price list as a CSV file. The file is checked first and nothing is saved until you confirm." route="/catalogue/import" />
      <Panel className="rise max-w-4xl">
        {suppliers.length ? (
          <CsvImport suppliers={suppliers} defaultSupplierId={suppliers.find((s) => s.id === requested)?.id ?? ""} template={csvTemplate} />
        ) : (
          <p>
            Add a supplier first.{" "}
            <Link href="/suppliers/new" className="underline underline-offset-4">
              Add Supplier
            </Link>
          </p>
        )}
      </Panel>
    </>
  );
}
