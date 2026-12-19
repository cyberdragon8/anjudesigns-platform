import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { tidyAbn, tidyDollars, tidyEmail, tidyMoney, tidyNumber, tidyPercent, tidyPostcode, tidyUrl, tidyWhole } from "@/lib/forms/format";
import { abn, email, money, optionalPercent, optionalUrl, postcode } from "@/lib/validation/common";

describe("fields are tidied when they are left", () => {
  it("emails are trimmed and lower case", () => {
    expect(tidyEmail("  Sam@Example.COM ")).toBe("sam@example.com");
    expect(email.safeParse(tidyEmail(" Sam@Example.com")).success).toBe(true);
  });

  it("money gets commas and two decimals, and a $ typed is fine", () => {
    expect(tidyMoney("2500")).toBe("2,500.00");
    expect(tidyMoney("$1,250.5")).toBe("1,250.50");
    expect(tidyMoney(" 85000 ")).toBe("85,000.00");
    expect(tidyMoney("")).toBe("");
    expect(tidyMoney("abc")).toBe("abc");
    expect(money().safeParse(tidyMoney("$45000.5")).success).toBe(true);
  });

  it("budgets are whole dollars with commas, keeping any cents typed", () => {
    expect(tidyDollars("85000")).toBe("85,000");
    expect(tidyDollars("$1,250.00")).toBe("1,250");
    expect(tidyDollars("1250.5")).toBe("1,250.50");
    expect(tidyDollars("")).toBe("");
    expect(tidyDollars("lots")).toBe("lots");
    expect(money().safeParse(tidyDollars("85000")).success).toBe(true);
  });

  it("web addresses get https:// when it was left off", () => {
    expect(tidyUrl("studioanju.com.au")).toBe("https://studioanju.com.au");
    expect(tidyUrl("www.maker.com/trade")).toBe("https://www.maker.com/trade");
    expect(tidyUrl("http://maker.com")).toBe("http://maker.com");
    expect(tidyUrl("maker")).toBe("maker");
    expect(tidyUrl("")).toBe("");
    expect(optionalUrl().safeParse(tidyUrl("maker.com.au")).success).toBe(true);
  });

  it("ABNs are spaced the way they are printed", () => {
    expect(tidyAbn("51824753556")).toBe("51 824 753 556");
    expect(tidyAbn("51-824-753-556")).toBe("51 824 753 556");
    expect(tidyAbn("1234")).toBe("1234");
    expect(abn.safeParse(tidyAbn("51824753556")).success).toBe(true);
  });

  it("postcodes keep their digits, leading zero and all", () => {
    expect(tidyPostcode(" 0800 ")).toBe("0800");
    expect(tidyPostcode("4 000")).toBe("4000");
    expect(postcode.safeParse(tidyPostcode(" 4000")).success).toBe(true);
  });

  it("whole numbers lose spaces, commas and leading zeros", () => {
    expect(tidyWhole(" 021 ")).toBe("21");
    expect(tidyWhole("1,000")).toBe("1000");
    expect(tidyWhole("-3")).toBe("-3");
    expect(tidyWhole("2.5")).toBe("2.5");
  });

  it("percentages lose the % sign", () => {
    expect(tidyPercent("12.5%")).toBe("12.5");
    expect(tidyPercent(" 40 % ")).toBe("40");
    expect(tidyPercent("lots")).toBe("lots");
    expect(tidyPercent("0140")).toBe("140");
    expect(tidyPercent("012.50")).toBe("12.5");
  });

  it("measurements lose spaces, commas and leading zeros", () => {
    expect(tidyNumber("04.20")).toBe("4.2");
    expect(tidyNumber("2,200")).toBe("2200");
    expect(tidyNumber("wide")).toBe("wide");
    expect(optionalPercent().safeParse(tidyPercent("25%")).success).toBe(true);
  });
});

// Every form in the browser checks its fields with the same zod schema the server uses, through zodResolver, so a
// value is judged the same way in both places, on leaving a field and on submit.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" ? [] : sourceFiles(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

const forms = ["app", "components"]
  .flatMap((dir) => sourceFiles(join(process.cwd(), dir)))
  .map((file) => ({ file: file.replace(process.cwd(), ""), text: readFileSync(file, "utf8") }))
  .filter(({ text }) => /\buseForm</.test(text));

async function schemaFor(text: string, name: string): Promise<z.ZodType | undefined> {
  // The schema is looked up in the module the form imports it from, as two modules can use the same name.
  for (const [, names, from] of text.matchAll(/import \{([^}]*)\} from "@\/lib\/([\w\/-]+)"/g)) {
    if (!names.split(",").some((n) => n.trim() === name)) continue;
    const mod = (await import(`@/lib/${from}`)) as Record<string, unknown>;
    const schema = mod[name];
    return schema instanceof z.ZodType ? schema : undefined;
  }
  return undefined;
}

// Values a form carries without a field of its own: set from the page it is on, or filled by a list of choices.
const carried = new Set([
  "/components/clipper/add-from-link.tsx: linkSchema.targetType",
  "/components/clipper/add-from-link.tsx: linkSchema.targetId",
  "/components/inspiration/add-inspiration.tsx: linkSchema.targetType",
  "/components/inspiration/add-inspiration.tsx: linkSchema.targetId",
  "/components/sourcing/save-template.tsx: templateSchema.content",
  "/components/sourcing/template-apply.tsx: templateSchema.description",
  "/components/sourcing/template-apply.tsx: templateSchema.content",
  "/components/sourcing/template-apply.tsx: templateSchema.roomType",
  "/components/sourcing/template-apply.tsx: templateSchema.styleTags",
]);
// Forms whose fields sit in several files that share one form, or are drawn from a list of choices.
const sharedAcrossFiles = new Set(["/components/proposals/proposal-workspace.tsx", "/components/proposals/settings-sections.tsx"]);

describe("every form checks its fields in the browser", () => {
  it("finds the forms", () => {
    expect(forms.length).toBeGreaterThan(40);
  });

  it("every schema in lib/validation that a form uses is found and is a zod schema", async () => {
    const unknown: string[] = [];
    for (const { file, text } of forms) {
      for (const [, name] of text.matchAll(/zodResolver\((\w+)/g)) {
        if (new RegExp(`(const|function) ${name}\\b`).test(text)) continue;
        if (!(await schemaFor(text, name))) unknown.push(`${file}: ${name}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it("every react-hook-form form uses zodResolver with a shared schema", () => {
    expect(forms.filter(({ text }) => !text.includes("zodResolver(")).map(({ file }) => file)).toEqual([]);
  });

  it("every field of each form's schema is a field the form shows or sets", async () => {
    const missing: string[] = [];
    for (const { file, text } of forms) {
      if (sharedAcrossFiles.has(file)) continue;
      for (const [, name] of text.matchAll(/zodResolver\((\w+)/g)) {
        const schema = await schemaFor(text, name);
        // A schema built in the file itself, or a refined schema without a plain shape, is checked by its own tests.
        if (!(schema instanceof z.ZodObject)) continue;
        for (const key of Object.keys(schema.shape)) {
          const used = new RegExp(`(name=["{\`]|["'\`.])${key}\\b|\\b${key}:`).test(text);
          if (!used && !carried.has(`${file}: ${name}.${key}`)) missing.push(`${file}: ${name}.${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
