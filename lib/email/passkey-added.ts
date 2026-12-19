import "server-only";
import { studioIdForAddress } from "./identity";
import { sendEmail } from "./index";
import { passkeyAddedEmail } from "./templates";

export async function sendPasskeyAdded(to: string, name: string) {
  await sendEmail({ kind: "passkey_added", studioId: await studioIdForAddress(to), to, ...passkeyAddedEmail({ name }) });
}
