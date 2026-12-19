// What Settings, Email shows about a studio's email setup: the status strip, which reply option is chosen, and
// the live previews of an inbox line and a project email subject. Pure, so it is unit tested.

import { firstName } from "./merge";
import { formatProjectCode, tagSubject } from "./codes";

export type ReplyMode = "shared" | "own";

/** Own domain once either address on the studio's own domain is filled in, otherwise the shared reply address. */
export function replyMode(settings: { fromAddress?: string | null; replyDomain?: string | null }): ReplyMode {
  return settings.fromAddress?.trim() || settings.replyDomain?.trim() ? "own" : "shared";
}

/** The name an email says it is from, matching how it is sent: "Dana at Harbour Interiors" or the studio's name. */
export function fromNameFor(style: string, studioName: string, userName: string): string {
  return (style === "studio" ? studioName : `${firstName(userName) || userName} at ${studioName}`).replace(/[<>"\r\n]/g, "");
}

/** The line a client sees in their inbox, such as Dana at Harbour Interiors <projects@harbour.com.au>. */
export function inboxLine(fromName: string, address: string): string {
  return `${fromName} <${address}>`;
}

/** The example code shown beside the code letters, or null while the letters are not valid yet. */
export function exampleCode(letters: string, next: number): string | null {
  const clean = letters.trim();
  return /^[A-Za-z]{1,5}$/.test(clean) ? formatProjectCode(clean.toUpperCase(), next) : null;
}

/** The subject of the sample email in the preview, tagged with its project code the way sent mail is. */
export function sampleSubject(code: string | null): string {
  return tagSubject("Quote request for the Harbour Residence", code);
}

export type SetupState = { sending: "ready" | "needs-setup"; replies: "ready" | "not-set-up" };

/**
 * Sending is ready once the studio's details for the footer are complete, since mail always goes out. Replies are
 * ready once there is somewhere for them to arrive: the studio's own reply domain, or the shared reply address.
 */
export function setupState(input: { missingDetails: number; replyDomain: string | null; sharedReplies: boolean }): SetupState {
  return { sending: input.missingDetails ? "needs-setup" : "ready", replies: input.replyDomain || input.sharedReplies ? "ready" : "not-set-up" };
}
