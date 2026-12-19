import { authenticateClipper, CLIP_LIMIT, json, preflight } from "@/lib/clipper/auth";
import { saveClip } from "@/lib/clipper/save";
import { clipRequestSchema } from "@/lib/validation/clipper";

// Saves a product the designer clipped from the page they were looking at. The extension read the page in
// the designer's own browser, so the server never visits it. Pictures and specification files are fetched
// here, by the server, under the same rules as Add From a Link: public web addresses only, size and time
// limits, and no proxy.

export const OPTIONS = preflight;
export const maxDuration = 60;

const MAX_BODY_BYTES = 200 * 1024;

export async function POST(request: Request) {
  const auth = await authenticateClipper(request, "product.clip", CLIP_LIMIT);
  if ("response" in auth) return auth.response;
  const { ctx } = auth;

  const raw = await request.text().catch(() => "");
  if (!raw || raw.length > MAX_BODY_BYTES) return json(request, raw ? 413 : 400, { error: raw ? "That is too much to send in one go. Shorten the description and try again." : "Nothing was sent." });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(request, 400, { error: "That request could not be read." });
  }
  const parsed = clipRequestSchema.safeParse(body);
  if (!parsed.success) {
    // Field names are sent back as the extension's form knows them, without the "product" wrapper.
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fieldErrors[String((issue.path[0] === "product" ? issue.path[1] : issue.path[0]) ?? "form")] ??= []).push(issue.message);
    return json(request, 400, { error: "Check the highlighted fields.", fieldErrors });
  }

  const { product, destination } = parsed.data;
  if (destination === "item" && !product.slotId) return json(request, 400, { error: "Choose the project, room and item to send it to.", fieldErrors: { slotId: ["Choose the item to add it to"] } });
  // A catalogue only clip never touches a project, whatever else was sent.
  const input = destination === "item" ? product : { ...product, projectId: "", slotId: "" };

  const result = await saveClip({ studioId: ctx.studio.id, userId: ctx.user.id, userName: ctx.user.name, canManageProjects: ctx.canManageProjects }, input, "clipper");
  if (!result.ok) return json(request, "fieldErrors" in result ? 400 : 409, "fieldErrors" in result ? { error: "Check the highlighted fields.", fieldErrors: result.fieldErrors } : { error: result.formError });

  return json(request, result.created ? 201 : 200, { productId: result.productId, productPath: `/catalogue/${result.productId}`, created: result.created, addedToItem: result.addedToItem, itemName: result.itemName });
}
