import "server-only";
import { studioIdForAddress } from "./identity";
import { codeBlock, layout, note, para, sendEmail } from "./index";

export async function sendSignInCode(to: string, code: string) {
  await sendEmail({
    kind: "sign_in_code",
    // The code is asked for before anyone is signed in, so the studio is found from the address.
    studioId: await studioIdForAddress(to),
    reason: `You are receiving this because someone asked to sign in to Studio Anju as ${to}.`,
    to,
    subject: `${code} Is Your Studio Anju Sign In Code`,
    text: `Your Studio Anju sign in code is ${code}. It expires in 10 minutes. If you did not ask for this code you can ignore this email.`,
    html: layout(
      "Your Sign In Code",
      `${para("Enter this code on the sign in screen to continue. It works once.", true)}
${codeBlock(code)}
${note("If you did not ask for this code, someone may have typed your email address by mistake. You can ignore this email and your account stays as it is.")}`,
      { eyebrow: "Sign In", preheader: `${code} is your sign in code. It expires in 10 minutes.` },
    ),
  });
}
