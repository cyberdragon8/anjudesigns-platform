import type { ProposalType } from "@/lib/proposals/types";
import type { LeadSource } from "./pipeline";

// Reads the obvious details out of a pasted enquiry without AI: email, phone, budget, rooms, address and a
// name where the writer gives one. Used when AI is switched off for tests, and as a fallback if AI fails.

export type LeadDraft = {
  clientName: string;
  contactName: string;
  email: string;
  phone: string;
  siteAddress: string;
  source: LeadSource;
  proposalType: ProposalType | "";
  rooms: string[];
  // Whole dollars as text for the form, or empty.
  budget: string;
  notes: string;
};

const roomNames = [
  "Living Room",
  "Lounge Room",
  "Family Room",
  "Dining Room",
  "Kitchen",
  "Butler's Pantry",
  "Main Bedroom",
  "Master Bedroom",
  "Guest Bedroom",
  "Kids' Rooms",
  "Bedroom",
  "Ensuite",
  "Bathroom",
  "Powder Room",
  "Laundry",
  "Study",
  "Home Office",
  "Media Room",
  "Rumpus Room",
  "Entry",
  "Hallway",
  "Alfresco",
  "Outdoor Area",
  "Balcony",
];

function findName(text: string): string {
  const intro = text.match(/\b(?:my name is|i am|i'm|this is|we are|we're)\s+((?:[A-Z][a-z'-]+)(?:\s+(?:and|&)\s+[A-Z][a-z'-]+)?(?:\s+[A-Z][a-z'-]+)?)/i);
  if (intro && /^[A-Z]/.test(intro[1]) && !/^(the|a|an|looking|interested|keen|after|hoping)\b/i.test(intro[1])) return intro[1].trim();
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const signOff = lines.findIndex((l) => /^(thanks|thank you|regards|kind regards|warm regards|best|best regards|cheers|many thanks)[,!.]?$/i.test(l));
  if (signOff >= 0) {
    const next = lines.slice(signOff + 1).find(Boolean);
    if (next && /^[A-Z][a-z'-]+(?:\s+(?:and|&)\s+[A-Z][a-z'-]+)?(?:\s+[A-Z][a-z'-]+){0,2}$/.test(next)) return next;
  }
  return "";
}

function findBudget(text: string): string {
  for (const m of text.matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k\b|K\b|m\b)?|\b(\d{2,4})\s?(k|K)\b/g)) {
    const raw = (m[1] ?? m[3] ?? "").replace(/,/g, "");
    const unit = (m[2] ?? m[4] ?? "").toLowerCase();
    let dollars = Number(raw);
    if (!Number.isFinite(dollars)) continue;
    if (unit === "k") dollars *= 1000;
    if (unit === "m") dollars *= 1_000_000;
    if (dollars >= 1000 && dollars <= 20_000_000) return String(Math.round(dollars));
  }
  return "";
}

function findRooms(text: string): string[] {
  const found: { name: string; at: number }[] = [];
  let rest = text;
  for (const name of roomNames) {
    const pattern = new RegExp(`\\b${name.replace(/'/g, "'?").replace(/ /g, "\\s+")}s?\\b`, "i");
    const m = rest.match(pattern);
    if (m && m.index !== undefined) {
      found.push({ name: name === "Master Bedroom" ? "Main Bedroom" : name === "Lounge Room" ? "Living Room" : name, at: m.index });
      // Blank out the match so "Bedroom" does not match again inside "Main Bedroom".
      rest = rest.slice(0, m.index) + " ".repeat(m[0].length) + rest.slice(m.index + m[0].length);
    }
  }
  return [...new Set(found.sort((a, b) => a.at - b.at).map((f) => f.name))];
}

function findType(text: string): ProposalType | "" {
  const t = text.toLowerCase();
  if (/full interior|whole (house|home) (design|fit ?out)|full design/.test(t)) return "full_interior_design";
  const furniture = /furniture|furnish|styling|style the|decorat|rugs|artwork/.test(t);
  const finishes = /finish|renovat|kitchen|bathroom|tiles|joinery|build|builder|selections for our build|paint colours/.test(t);
  if (furniture && finishes) return "full_interior_design";
  if (furniture) return "furniture_styling";
  if (finishes) return "interiors_finishes";
  return "";
}

function findSource(text: string): LeadSource {
  const t = text.toLowerCase();
  if (/instagram|insta\b|your (feed|posts|reels)/.test(t)) return "instagram";
  if (/worked with you|again|last time|previous project|you did our/.test(t)) return "repeat_client";
  if (/recommend|referr|referred|friend|word of mouth|told us about/.test(t)) return "referral";
  if (/website|google|found you online|your site/.test(t)) return "website";
  return "other";
}

export function extractLeadHeuristic(text: string): LeadDraft {
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? "";
  const phone = text.match(/(?:\+61\s?|\b0)[2-478](?:[\s-]?\d){8}\b/)?.[0]?.trim() ?? "";
  const street = text.match(
    /\b\d+[A-Za-z]?(?:\/\d+)?\s+(?:[A-Z][A-Za-z']+\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Drive|Dr|Court|Ct|Crescent|Cres|Place|Pl|Lane|Ln|Terrace|Tce|Parade|Pde|Close|Cl|Way|Boulevard|Blvd|Esplanade|Highway|Hwy)\b(?:,?\s+[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)*)?(?:,?\s+(?:QLD|NSW|VIC|SA|WA|TAS|NT|ACT))?(?:\s+\d{4})?/,
  );
  const name = findName(text);
  return {
    clientName: name,
    contactName: name,
    email,
    phone,
    siteAddress: street?.[0]?.trim() ?? "",
    source: findSource(text),
    proposalType: findType(text),
    rooms: findRooms(text),
    budget: findBudget(text),
    notes: text.trim().slice(0, 4000),
  };
}
