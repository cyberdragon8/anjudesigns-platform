import { initBotId } from "botid/client/core";

// Attaches the bot check to the request that sends a sign in code. The server decides what to do with the result.
initBotId({ protect: [{ path: "/api/auth/email-otp/send-verification-otp", method: "POST" }] });
