import "server-only";
import { layout, sendEmail } from "./index";

export async function sendSignInCode(to: string, code: string) {
  await sendEmail({
    to,
    subject: `Your Studio Anju Sign In Code: ${code}`,
    text: `Your Studio Anju sign in code is ${code}. It expires in 10 minutes. If you did not ask for this code you can ignore this email.`,
    html: layout(
      "Your Sign In Code",
      `<p style="margin:0 0 20px">Enter this code to finish signing in. It expires in 10 minutes.</p>
<p style="margin:0 0 20px;font-size:34px;letter-spacing:8px;font-weight:600">${code}</p>
<p style="margin:0;color:#6b635a">If you did not ask for this code you can ignore this email.</p>`,
    ),
  });
}
