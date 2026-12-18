import type { ChatReply, ChatRequest } from "./model";

/** The language model behind Ask. Streams text as it comes; returns the whole reply. */
export interface ChatModel {
  respond(request: ChatRequest, onText: (delta: string) => void): Promise<ChatReply>;
}
