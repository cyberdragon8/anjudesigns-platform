import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import type { ProposalContent } from "@/lib/db/schema";
import { aiMocked, models } from "./models";

const schema = z.object({
  title: z.string(),
  sections: z.array(z.object({ heading: z.string(), body: z.string() })),
});

export type ProposalFacts = {
  studioName: string;
  projectName: string;
  clientName: string | null;
  siteAddress: string | null;
  brief: string | null;
  scope: string | null;
  constraints: string | null;
  budget: string | null;
  designFee: string | null;
  startDate: string | null;
  targetDate: string | null;
  rooms: { name: string; notes: string | null }[];
  designerNotes: string;
};

const system = `You write client proposals for an Australian interior design studio. The proposal is sent to a homeowner, so it should read as warm, confident and clear, in plain Australian English.

Rules:
- Use only the facts provided. Never invent prices, dates, inclusions, product names or promises. If a fact is missing, leave it out.
- Never mention trade pricing, supplier discounts or studio margin.
- Write these sections in this order, skipping any that have no facts to support them: Introduction, Our Understanding of Your Brief, Scope of Work, Rooms and Spaces, How We Work, Timeline, Investment, Next Steps.
- Headings use Title Case.
- Body text is plain text. Separate paragraphs with a blank line. For lists, start each item on its own line with "- ".
- Do not use em dashes or en dashes.
- Keep the whole proposal to roughly 500 to 800 words.`;

export async function generateProposal(facts: ProposalFacts): Promise<ProposalContent> {
  if (aiMocked()) {
    return {
      title: `Interior Design Proposal: ${facts.projectName}`,
      sections: [
        { heading: "Introduction", body: `Thank you for inviting ${facts.studioName} to work on your home.` },
        { heading: "Scope of Work", body: "- Concept design\n- Furniture and finishes selection\n- Ordering and installation" },
        { heading: "Next Steps", body: "Reply to approve this proposal and we will book your concept presentation." },
      ],
    };
  }

  const { output } = await generateText({
    model: models.writing,
    system,
    output: Output.object({ schema }),
    prompt: `Write the proposal from these facts.\n\n<facts>\n${JSON.stringify(facts, null, 2)}\n</facts>`,
  });
  return output;
}
