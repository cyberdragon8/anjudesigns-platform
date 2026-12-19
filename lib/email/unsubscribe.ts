import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { studios } from "@/lib/db/schema";
import { getKind, type MessageKind } from "./kinds";
import { ALL_KINDS, recipientState, setPreference, type PreferenceMethod } from "./preferences";
import { isSubscribed } from "./rules";
import { readUnsubscribeToken, type UnsubscribeTarget } from "./unsubscribe-token";

// What the unsubscribe link does. The link names one studio, one address and one kind, and nothing else can be
// changed with it. A choice made here takes effect for the very next message.

export type UnsubscribeView =
  | { state: "invalid" | "expired" }
  | { state: "ready"; target: UnsubscribeTarget; kind: MessageKind; studioName: string; subscribed: boolean; allStopped: boolean };

export async function readUnsubscribe(token: string | null | undefined): Promise<UnsubscribeView> {
  const read = readUnsubscribeToken(token);
  if (!read.ok) return { state: read.reason };
  const kind = getKind(read.target.kind);
  if (!kind || kind.class !== "optional") return { state: "invalid" };
  const [studio] = await db.select({ name: studios.name }).from(studios).where(eq(studios.id, read.target.studioId)).limit(1);
  if (!studio) return { state: "invalid" };
  const state = await recipientState(read.target.studioId, read.target.channel, read.target.address, kind);
  return { state: "ready", target: read.target, kind, studioName: studio.name, subscribed: isSubscribed(kind, state), allStopped: state.all === false };
}

/**
 * Applies a choice made with the link. scope "kind" stops the one kind of message the link came in, "all" stops
 * every optional message from the studio, and "resubscribe" undoes both for someone who pressed by mistake.
 */
export async function applyUnsubscribe(token: string | null | undefined, scope: "kind" | "all" | "resubscribe", method: PreferenceMethod): Promise<UnsubscribeView> {
  const view = await readUnsubscribe(token);
  if (view.state !== "ready") return view;
  const base = { studioId: view.target.studioId, channel: view.target.channel, address: view.target.address, method };
  if (scope === "resubscribe") {
    await setPreference({ ...base, kind: view.kind.id, subscribed: true });
    if (view.allStopped) await setPreference({ ...base, kind: ALL_KINDS, subscribed: true });
    return { ...view, subscribed: true, allStopped: false };
  }
  await setPreference({ ...base, kind: view.kind.id, subscribed: false });
  if (scope === "all") await setPreference({ ...base, kind: ALL_KINDS, subscribed: false });
  return { ...view, subscribed: false, allStopped: scope === "all" || view.allStopped };
}
