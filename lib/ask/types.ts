import type { InferUITools, UIDataTypes, UIMessage } from "ai";
import type { AskTools } from "./tools";

// The shape of an Ask AI conversation, shared by the route and the palette. Type only, so the browser never loads the tools.
export type AskUIMessage = UIMessage<never, UIDataTypes, InferUITools<AskTools>>;
