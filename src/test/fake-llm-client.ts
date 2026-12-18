import type { ChatMessage, CompletionOptions, CompletionResult, LLMClient } from "../llm/types.js";

export const FAKE_REPLY: CompletionResult = {
  text: "The build failed because a test assertion failed.\nFix: update the expected value.",
  inputTokens: 123,
  outputTokens: 45,
};

/** Test double for LLMClient: returns a fixed reply (or throws) and records every call. */
export class FakeLLMClient implements LLMClient {
  readonly model = "fake-model";
  readonly calls: { messages: ChatMessage[]; options: CompletionOptions }[] = [];

  constructor(
    private readonly reply: CompletionResult = FAKE_REPLY,
    private readonly failWith?: Error,
  ) {}

  async complete(messages: ChatMessage[], options: CompletionOptions): Promise<CompletionResult> {
    this.calls.push({ messages, options });
    if (this.failWith) {
      throw this.failWith;
    }
    return this.reply;
  }
}
