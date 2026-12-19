import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { repeatsUnit, sameLabel, splitLabelUnit } from "@/lib/forms/label-unit";

describe("a field's unit is said once", () => {
  it("shows a unit in brackets to screen readers only when the field shows the same unit", () => {
    expect(splitLabelUnit("Trade Discount (%)", { after: "%" })).toEqual({ visible: "Trade Discount", hidden: " (%)" });
    expect(splitLabelUnit("Usual Lead Time (Days)", { after: "days" })).toEqual({ visible: "Usual Lead Time", hidden: " (Days)" });
    expect(splitLabelUnit("Width (mm)", { after: "mm" })).toEqual({ visible: "Width", hidden: " (mm)" });
    expect(splitLabelUnit("Retail Price (AUD)", { before: "$" })).toEqual({ visible: "Retail Price", hidden: " (AUD)" });
  });

  it("leaves a label alone when the field shows no unit, or a different one", () => {
    expect(splitLabelUnit("Room Budget (AUD)", {})).toEqual({ visible: "Room Budget (AUD)", hidden: "" });
    expect(splitLabelUnit("Length (m)", { after: "mm" })).toEqual({ visible: "Length (m)", hidden: "" });
    expect(splitLabelUnit("Supplier Name", { after: "%" })).toEqual({ visible: "Supplier Name", hidden: "" });
  });

  it("knows when a visible label still names its unit", () => {
    expect(repeatsUnit("Deposit Percent", { after: "%" })).toBe(true);
    expect(repeatsUnit("Lead Time in Days", { after: "days" })).toBe(true);
    expect(repeatsUnit("Budget in AUD", { before: "$" })).toBe(true);
    expect(repeatsUnit("Trade Discount", { after: "%" })).toBe(false);
    expect(repeatsUnit("Usual Lead Time", { after: "days" })).toBe(false);
  });

  it("matches a field label to its section title as a person reads them", () => {
    expect(sameLabel("Notes", "Notes")).toBe(true);
    expect(sameLabel("notes ", "Notes")).toBe(true);
    expect(sameLabel("Design Brief", "Design Brief")).toBe(true);
    expect(sameLabel("Design Brief", "Brief")).toBe(false);
  });
});

// Every field in the app that shows a unit inside the box, checked so its visible label never says the unit again.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" ? [] : sourceFiles(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

const prop = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

function labelsOf(tag: string) {
  const plain = prop(tag, "label");
  if (plain !== undefined) return [plain];
  const expression = tag.match(/\slabel=\{([^}]*)\}/)?.[1] ?? "";
  return [...expression.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}

describe("every form", () => {
  const fields = ["app", "components"].flatMap((dir) => sourceFiles(join(process.cwd(), dir))).flatMap((file) => {
    const text = readFileSync(file, "utf8");
    return [...text.matchAll(/<(TextField|UnitField)\b[\s\S]*?\/>/g)].map((m) => ({ file, tag: m[0] }));
  });

  it("finds the fields it checks", () => {
    expect(fields.length).toBeGreaterThan(50);
  });

  it("never repeats a unit the field already shows", () => {
    const repeated = fields.flatMap(({ file, tag }) => {
      const unit = { before: prop(tag, "before") ?? prop(tag, "prefix"), after: prop(tag, "after") ?? prop(tag, "suffix")?.split(" ")[0] };
      if (!unit.before && !unit.after) return [];
      return labelsOf(tag)
        .filter((label) => repeatsUnit(splitLabelUnit(label, unit).visible, unit))
        .map((label) => `${file.replace(process.cwd(), "")}: ${label}`);
    });
    expect(repeated).toEqual([]);
  });
});
