"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const selectClass = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm";

export function CatalogueFilters({ suppliers, categories }: { suppliers: { id: string; name: string }[]; categories: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const ids = { q: useId(), supplier: useId(), category: useId(), status: useId() };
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
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto] lg:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        apply({ q: q.trim() });
      }}
    >
      <div className="grid gap-1.5">
        <label htmlFor={ids.q} className="text-sm font-medium">
          Search
        </label>
        <Input id={ids.q} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, brand or product code" maxLength={100} className="bg-card" />
      </div>
      <div className="grid gap-1.5">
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
        <label htmlFor={ids.category} className="text-sm font-medium">
          Category
        </label>
        <select id={ids.category} className={selectClass} value={params.get("category") ?? ""} onChange={(e) => apply({ category: e.target.value })}>
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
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
      <Button type="submit" variant="outline">
        Search
      </Button>
    </form>
  );
}
