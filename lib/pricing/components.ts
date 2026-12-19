// The cost of a finished item that is made from parts: fabric, a frame, hardware, a custom finish, and the cost of
// making or assembling it. Pure functions, integer cents. Costs include GST, like every supplier price here.

export type ComponentInput = {
  // How much one finished item needs, in thousandths of the unit. 2.5 metres is 2500.
  quantityMilli: number;
  // What one unit costs the studio. Null when the cost is not known yet.
  unitCostCents: number | null;
};

export const MILLI = 1000;

/** Text such as "2.5" as thousandths. Null when it is not a number above zero with at most three decimal places. */
export function parseMilli(text: string | null | undefined): number | null {
  const cleaned = (text ?? "").trim();
  if (!/^\d{1,5}(\.\d{1,3})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  const milli = Number(whole) * MILLI + Number(fraction.padEnd(3, "0"));
  return milli > 0 ? milli : null;
}

/** Thousandths as plain text: 2500 becomes "2.5", 1000 becomes "1". */
export function formatMilli(milli: number): string {
  const whole = Math.trunc(milli / MILLI);
  const fraction = String(Math.abs(milli % MILLI)).padStart(3, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

/** What one component adds to the cost of one finished item. Null when its unit cost is not known. */
export function componentUnitCost(component: ComponentInput): number | null {
  if (component.unitCostCents == null) return null;
  return Math.round((component.unitCostCents * component.quantityMilli) / MILLI);
}

/** How much of a component the whole order needs, in thousandths: per finished item times how many are being made. */
export const componentNeedMilli = (component: Pick<ComponentInput, "quantityMilli">, finishedQuantity: number): number => component.quantityMilli * finishedQuantity;

/** What a component costs across the whole order. Worked from the cost per finished item so lines add up to totals. */
export function componentTotalCost(component: ComponentInput, finishedQuantity: number): number | null {
  const each = componentUnitCost(component);
  return each == null ? null : each * finishedQuantity;
}

export type BuildUp = {
  // Parts and making for one finished item. Components with no cost yet are left out and counted in unpriced.
  perUnitCents: number;
  componentsPerUnitCents: number;
  makingPerUnitCents: number;
  totalCents: number;
  unpriced: number;
};

/** Parts and making for one finished item, and for however many are being made. */
export function buildUp(input: { components: ComponentInput[]; makingCostCents: number | null; finishedQuantity: number }): BuildUp {
  let componentsPerUnitCents = 0;
  let unpriced = 0;
  for (const component of input.components) {
    const each = componentUnitCost(component);
    if (each == null) unpriced += 1;
    else componentsPerUnitCents += each;
  }
  const makingPerUnitCents = input.makingCostCents ?? 0;
  const perUnitCents = componentsPerUnitCents + makingPerUnitCents;
  return { perUnitCents, componentsPerUnitCents, makingPerUnitCents, totalCents: perUnitCents * input.finishedQuantity, unpriced };
}
