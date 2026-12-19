// Cutting a record into passages for the knowledge index, and the hash that says whether a passage changed.
// Pure, so it is unit tested.
//
// A record's text is split at its "## " section headings. Short sections are packed together up to about 600
// tokens. A section longer than about 800 tokens is cut at paragraphs, then sentences, then words, and each piece
// after the first starts with the end of the one before (about 80 tokens) so nothing is lost at a cut.

import { createHash } from "node:crypto";
import type { KnowledgeChunk, KnowledgeDoc } from "./types";

// About four characters to a token for English.
export const CHARS_PER_TOKEN = 4;
export const TARGET_TOKENS = 600;
export const MAX_TOKENS = 800;
export const OVERLAP_TOKENS = 80;
// A record longer than this is cut short. Long email threads and documents keep their first part.
export const MAX_DOC_CHARS = 60_000;

export const estimateTokens = (text: string) => Math.ceil(text.length / CHARS_PER_TOKEN);

/** Tidies text for the index: one space between words, at most one blank line, no stray markup. */
export function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/<[^>]{1,200}>/g, " ")
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type Section = { heading: string | null; body: string };

export function splitSections(text: string): Section[] {
  const sections: Section[] = [];
  let current: Section = { heading: null, body: "" };
  for (const line of text.split("\n")) {
    const h = line.match(/^##\s+(.+)$/);
    if (h) {
      if (current.heading || current.body.trim()) sections.push(current);
      current = { heading: h[1].trim(), body: "" };
    } else current.body += `${line}\n`;
  }
  if (current.heading || current.body.trim()) sections.push(current);
  return sections.map((s) => ({ heading: s.heading, body: s.body.trim() })).filter((s) => s.body || s.heading);
}

// The last few words of a piece, about OVERLAP_TOKENS long, cut at a word.
function tail(text: string, chars: number): string {
  if (text.length <= chars) return text;
  const cut = text.slice(text.length - chars);
  const space = cut.indexOf(" ");
  return (space >= 0 && space < cut.length - 1 ? cut.slice(space + 1) : cut).trim();
}

// Cuts text into pieces no longer than max characters, at the largest unit that fits.
function cutPieces(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  for (const sep of [/\n\n/, /\n/, /(?<=[.!?])\s+/, /\s+/]) {
    const parts = text.split(sep).filter((p) => p.trim());
    if (parts.length < 2) continue;
    const pieces: string[] = [];
    let buf = "";
    for (const part of parts) {
      const joined = buf ? `${buf}${sep.source === "\\n\\n" ? "\n\n" : sep.source === "\\n" ? "\n" : " "}${part}` : part;
      if (joined.length <= max) buf = joined;
      else {
        if (buf) pieces.push(buf);
        buf = part;
      }
    }
    if (buf) pieces.push(buf);
    return pieces.flatMap((p) => (p.length > max ? cutPieces(p, max) : [p]));
  }
  // One enormous word: cut it by length.
  const pieces: string[] = [];
  for (let i = 0; i < text.length; i += max) pieces.push(text.slice(i, i + max));
  return pieces;
}

/** Cuts text into passages of about TARGET_TOKENS, never more than MAX_TOKENS plus the overlap and heading. */
export function chunkText(text: string): string[] {
  const clean = tidy(text).slice(0, MAX_DOC_CHARS);
  if (!clean) return [];
  const target = TARGET_TOKENS * CHARS_PER_TOKEN;
  const max = MAX_TOKENS * CHARS_PER_TOKEN;
  const overlap = OVERLAP_TOKENS * CHARS_PER_TOKEN;
  const out: string[] = [];
  let buf = "";
  const flush = () => {
    if (buf.trim()) out.push(buf.trim());
    buf = "";
  };
  for (const section of splitSections(clean)) {
    const head = section.heading ? `## ${section.heading}\n` : "";
    const whole = `${head}${section.body}`.trim();
    if (whole.length <= max) {
      // Packs short sections together.
      if (buf && buf.length + whole.length + 2 > target) flush();
      buf = buf ? `${buf}\n\n${whole}` : whole;
      continue;
    }
    flush();
    // A long section: cut it, repeat its heading on every piece and carry the end of each piece into the next.
    const pieces = cutPieces(section.body, max - head.length - overlap);
    let previous = "";
    for (const piece of pieces) {
      const lead = previous ? `${tail(previous, overlap)} ` : "";
      out.push(`${head}${lead}${piece}`.trim());
      previous = piece;
    }
  }
  flush();
  return out;
}

/** SHA-256 of everything that goes into a passage. A change to any part means it is embedded again. */
export function contentHash(parts: { visibility: string; title: string; url: string; text: string; projectId: string | null }): string {
  return createHash("sha256").update([parts.visibility, parts.title, parts.url, parts.projectId ?? "", parts.text].join("\u0000")).digest("hex");
}

/** What is embedded for a passage: its record's title, then its text. */
export const embeddingInput = (chunk: { title: string; text: string }) => `${chunk.title}\n${chunk.text}`.slice(0, 8000);

/** A record's passages, ready to compare with what is stored. */
export function chunkDoc(doc: KnowledgeDoc): KnowledgeChunk[] {
  return chunkText(doc.text).map((text, chunkIndex) => ({
    sourceType: doc.sourceType,
    sourceId: doc.sourceId,
    chunkIndex,
    projectId: doc.projectId,
    visibility: doc.visibility,
    title: doc.title,
    url: doc.url,
    text,
    contentHash: contentHash({ ...doc, text }),
  }));
}
