"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const selectClass = "h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm";

export function CatalogueFilters({ suppliers, types }: { suppliers: { id: string; name: string }[]; types: { key: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const ids = { q: useId(), supplier: useId(), type: useId(), status: useId() };
  const [q, setQ] = useState(params.get("q") ?? "");

  function apply(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <form
      role="search"
      aria-label="Filter products"
      className="grid grid-cols-2 gap-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto] lg:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        apply({ q: q.trim() });
      }}
    >
      <div className="col-span-2 grid gap-1.5 sm:col-span-1">
        <label htmlFor={ids.q} className="text-sm font-medium">
          Search
        </label>
        <Input id={ids.q} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, brand or product code" maxLength={100} className="bg-card" />
      </div>
      <div className="col-span-2 grid gap-1.5 sm:col-span-1">
        <label htmlFor={ids.supplier} className="text-sm font-medium">
          Supplier
        </label>
        <select id={ids.supplier} className={selectClass} value={params.get("supplier") ?? ""} onChange={(e) => apply({ supplier: e.target.value })}>
          <option value="">All Suppliers</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={ids.type} className="text-sm font-medium">
          Type
        </label>
        <select id={ids.type} className={selectClass} value={params.get("type") ?? ""} onChange={(e) => apply({ type: e.target.value })}>
          <option value="">All Types</option>
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={ids.status} className="text-sm font-medium">
          Show
        </label>
        <select id={ids.status} className={selectClass} value={params.get("status") ?? ""} onChange={(e) => apply({ status: e.target.value })}>
          <option value="">Current Products</option>
          <option value="discontinued">Discontinued</option>
        </select>
      </div>
      <Button type="submit" variant="outline" className="col-span-2 lg:col-span-1">
        Search
      </Button>
    </form>
  );
}
