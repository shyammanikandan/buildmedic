export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionOptions {
  temperature: number;
  maxOutputTokens: number;
}

export interface CompletionResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Provider-agnostic LLM client. The rest of the app depends only on this interface,
 * so the provider (OpenAI today) can be swapped without touching callers.
 */
export interface LLMClient {
  /** Model identifier reported back to API callers. */
  readonly model: string;
  complete(messages: ChatMessage[], options: CompletionOptions): Promise<CompletionResult>;
}
