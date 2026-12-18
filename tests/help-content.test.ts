import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as helpKit from "@/components/help";
import { helpIcons } from "@/components/help/icons";

const dir = "content/help";
const articles = readdirSync(dir)
  .filter((f) => f.endsWith(".mdx"))
  .map((f) => ({ file: f, text: readFileSync(join(dir, f), "utf8") }));

describe("help article content", () => {
  it("names only icons the diagram kit knows", () => {
    for (const { file, text } of articles) {
      for (const [, name] of text.matchAll(/icon:\s*"([^"]+)"/g)) expect(name in helpIcons, `${file}: unknown icon "${name}"`).toBe(true);
    }
  });

  it("uses only components the diagram kit provides", () => {
    for (const { file, text } of articles) {
      for (const [, tag] of text.matchAll(/<([A-Z][A-Za-z]*)/g)) expect(tag in helpKit, `${file}: unknown component <${tag}>`).toBe(true);
    }
  });

  it("has no em or en dashes", () => {
    for (const { file, text } of articles) expect(/[–—]/.test(text), file).toBe(false);
  });
});
