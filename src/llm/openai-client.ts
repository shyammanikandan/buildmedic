import OpenAI from "openai";
import { z } from "zod";
import { requiredString } from "../config/env.js";
import type { ChatMessage, CompletionOptions, CompletionResult, LLMClient } from "./types.js";

export const DEFAULT_OPENAI_TIMEOUT_MS = 20_000;
const OPENAI_MAX_RETRIES = 2;

/** OPENAI_* environment variables. Exported so the server can validate all its settings at once. */
export const openAIEnvSchema = z.object({
  OPENAI_API_KEY: requiredString,
  OPENAI_MODEL: requiredString,
  OPENAI_TIMEOUT_MS: z.coerce
    .number({ error: "must be a positive integer (milliseconds)" })
    .int({ error: "must be a positive integer (milliseconds)" })
    .positive({ error: "must be a positive integer (milliseconds)" })
    .default(DEFAULT_OPENAI_TIMEOUT_MS),
});

export interface OpenAIConfig {
  apiKey: string;
  model: string;
  timeoutMs: number;
}

/** Creates an LLMClient backed by the OpenAI Chat Completions API, from already validated settings. */
export function createOpenAIClient(config: OpenAIConfig): LLMClient {
  const openai = new OpenAI({
    apiKey: config.apiKey,
    timeout: config.timeoutMs,
    maxRetries: OPENAI_MAX_RETRIES,
  });

  return {
    model: config.model,

    async complete(messages: ChatMessage[], options: CompletionOptions): Promise<CompletionResult> {
      const response = await openai.chat.completions.create({
        model: config.model,
        messages,
        temperature: options.temperature,
        max_completion_tokens: options.maxOutputTokens,
      });

      const choice = response.choices[0];
      if (!choice) {
        throw new Error("OpenAI returned no choices");
      }
      if (choice.finish_reason === "length") {
        throw new Error(
          `OpenAI response was cut off at the max output token limit (${options.maxOutputTokens})`,
        );
      }

      return {
        text: choice.message.content ?? "",
        inputTokens: response.usage?.prompt_tokens ?? 0,
        outputTokens: response.usage?.completion_tokens ?? 0,
      };
    },
  };
}
