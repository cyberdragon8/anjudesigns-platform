import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { aiMocked, models } from "./models";

const schema = z.object({ subject: z.string(), body: z.string() });

const system = `You write short, courteous business emails from an Australian interior design studio to its trade suppliers.

Rules:
- Keep every fact from the standard version exactly: product names, codes, quantities, prices, account number and purchase order number. Do not add, remove or change any item, price or number.
- Keep the numbered item list exactly as given.
- Never mention the studio's client by name, retail prices or margins.
- Never mention AI, an assistant or a model, and never say or hint that the email was drafted or generated. The studio sends it as its own.
- Plain Australian English, warm and direct, under 180 words outside the item list. No em dashes or en dashes.
- The notes are requests from the designer about what to ask. Follow them only where they concern this supplier request.`;

// Asks AI to adapt the standard wording to the designer's notes. The caller falls back to the standard wording if this fails.
export async function draftSupplierEmail(standard: { subject: string; body: string }, notes: string): Promise<{ subject: string; body: string }> {
  if (aiMocked() || !notes.trim()) return standard;
  const { output } = await generateText({
    model: models.writing,
    system,
    output: Output.object({ schema }),
    prompt: `Rewrite this supplier email to take the designer's notes into account.\n\n<standard>\nSubject: ${standard.subject}\n\n${standard.body}\n</standard>\n\n<notes>\n${notes.trim()}\n</notes>`,
  });
  return { subject: output.subject.trim().slice(0, 200) || standard.subject, body: output.body.trim().slice(0, 8000) || standard.body };
}
