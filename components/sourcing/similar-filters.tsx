import { useId } from "react";

const field = "h-11 w-full rounded-md border border-input bg-card px-3.5 text-sm";
const labelClass = "text-sm font-medium";

export type SimilarFilterValues = { type?: string; supplier?: string; min?: string; max?: string; wmin?: string; wmax?: string; dmin?: string; dmax?: string; hmin?: string; hmax?: string; stock?: string };

function Pair({ legend, lo, hi, values, unit }: { legend: string; lo: keyof SimilarFilterValues; hi: keyof SimilarFilterValues; values: SimilarFilterValues; unit: string }) {
  const a = useId();
  const b = useId();
  return (
    <fieldset className="grid gap-1.5">
      <legend className={labelClass}>
        {legend} <span className="font-normal text-muted-foreground">({unit})</span>
      </legend>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        <label htmlFor={a} className="sr-only">
          {legend} From
        </label>
        <input id={a} name={lo} defaultValue={values[lo] ?? ""} inputMode="decimal" maxLength={8} placeholder="From" autoComplete="off" className={field} />
        <label htmlFor={b} className="sr-only">
          {legend} To
        </label>
        <input id={b} name={hi} defaultValue={values[hi] ?? ""} inputMode="decimal" maxLength={8} placeholder="To" autoComplete="off" className={field} />
      </div>
    </fieldset>
  );
}

/**
 * The filter fields for Find Similar: category, supplier, price range, size range and in stock.
 * Plain named fields, so they work in a page form that changes the address and in the photo search alike.
 */
export function SimilarFilterFields({ values, types, suppliers, narrow }: { values: SimilarFilterValues; types: { key: string; name: string }[]; suppliers: { id: string; name: string }[]; narrow?: boolean }) {
  const ids = { type: useId(), supplier: useId(), stock: useId() };
  return (
    <div className={narrow ? "grid gap-x-5 gap-y-4 sm:grid-cols-2" : "grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-4"}>
      <div className="grid gap-1.5">
        <label htmlFor={ids.type} className={labelClass}>
          Category
        </label>
        <select id={ids.type} name="type" defaultValue={values.type ?? ""} className={field}>
          <option value="">Any Category</option>
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={ids.supplier} className={labelClass}>
          Supplier
        </label>
        <select id={ids.supplier} name="supplier" defaultValue={values.supplier ?? ""} className={field}>
          <option value="">Any Supplier</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <Pair legend="Price" lo="min" hi="max" values={values} unit="AUD" />
      <Pair legend="Width" lo="wmin" hi="wmax" values={values} unit="cm" />
      <Pair legend="Depth" lo="dmin" hi="dmax" values={values} unit="cm" />
      <Pair legend="Height" lo="hmin" hi="hmax" values={values} unit="cm" />
      <div className="flex min-h-11 items-center gap-2.5 self-end">
        <input id={ids.stock} type="checkbox" name="stock" value="1" defaultChecked={values.stock === "1"} className="size-5 accent-[var(--foreground)]" />
        <label htmlFor={ids.stock} className={labelClass}>
          In Stock Only
        </label>
      </div>
    </div>
  );
}
