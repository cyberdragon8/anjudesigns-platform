import "server-only";
import { studioIdForAddress } from "./identity";
import { escapeHtml, layout, note, para, sendEmail } from "./index";

export async function sendPasskeyAdded(to: string, name: string) {
  const first = name.split(" ")[0] || "there";
  await sendEmail({
    kind: "passkey_added",
    studioId: await studioIdForAddress(to),
    to,
    subject: "A Passkey Was Added to Your Studio Anju Account",
    text: `Hi ${first},\n\nA passkey was just added to your Studio Anju account. You can now sign in with it instead of an email code.\n\nIf this was not you, sign in with an email code, open Security and remove the passkey, then contact support.`,
    html: layout(
      "A Passkey Was Added",
      `${para(`Hi ${escapeHtml(first)},`)}
${para("A passkey was just added to your Studio Anju account. Next time you can sign in with your face, fingerprint or device PIN instead of an email code.", true)}
${note("If this was not you, sign in with an email code, open Security and remove the passkey, then contact support.")}`,
      { eyebrow: "Security", preheader: "You can now sign in with a passkey." },
    ),
  });
}
