import type { InferUITools, UIMessage } from "ai";
import type { AssistantSource } from "@/lib/knowledge/types";
import type { AskTools } from "./tools";

// The shape of an assistant conversation, shared by the route and the panel. Type only, so the browser never loads the tools.
// data-sources: the records found for the question, shown as source cards when the answer links to them.
// data-followups: up to three short follow up questions, sent once the answer is finished.
export type AskDataParts = { sources: AssistantSource[]; followups: string[] };
export type AskUIMessage = UIMessage<never, AskDataParts, InferUITools<AskTools>>;
