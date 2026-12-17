import "server-only";
import { escapeHtml, layout, sendEmail } from "./index";

export async function sendPasskeyAdded(to: string, name: string) {
  const first = name.split(" ")[0] || "there";
  await sendEmail({
    to,
    subject: "A Passkey Was Added to Your Studio Anju Account",
    text: `Hi ${first},\n\nA passkey was just added to your Studio Anju account. You can now sign in with it instead of an email code.\n\nIf this was not you, sign in with an email code, open Security and remove the passkey, then contact support.`,
    html: layout(
      "A Passkey Was Added",
      `<p style="margin:0 0 16px">Hi ${escapeHtml(first)},</p>
<p style="margin:0 0 16px">A passkey was just added to your Studio Anju account. You can now sign in with it instead of an email code.</p>
<p style="margin:0;color:#6b635a">If this was not you, sign in with an email code, open Security and remove the passkey, then contact support.</p>`,
    ),
  });
}
