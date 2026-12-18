import { liveEtag } from "@/lib/presentations/live";
import { heartbeat, liveState, loadLive } from "@/lib/presentations/live-server";

// Followers and the presenter ask this every second or so while presenting live. It answers with the
// presenter's screen, whether the session has ended and when the last decision was made, and for the
// presenter, how many are following. Asking also counts as a follower's heartbeat. An unchanged answer
// is a 304 with no body. Nothing here is ever cached: every answer depends on who is asking.
export async function GET(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const noStore = { "Cache-Control": "private, no-store, max-age=0" };
  const live = await loadLive(sessionId);
  if (!live) return Response.json({ error: "Not found" }, { status: 404, headers: noStore });

  await heartbeat(live.session, live.viewer);
  const state = await liveState(live.session, live.viewer);
  const etag = liveEtag(state);
  const headers = { ...noStore, ETag: etag, Vary: "Cookie" };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return Response.json(state, { headers });
}
