import "server-only";
import { studioIdForAddress } from "./identity";
import { sendEmail } from "./index";
import { signInCodeEmail } from "./templates";

export async function sendSignInCode(to: string, code: string) {
  const email = signInCodeEmail({ code });
  await sendEmail({
    kind: "sign_in_code",
    // The code is asked for before anyone is signed in, so the studio is found from the address.
    studioId: await studioIdForAddress(to),
    reason: `You are receiving this because someone asked to sign in to Studio Anju as ${to}.`,
    to,
    ...email,
  });
}
