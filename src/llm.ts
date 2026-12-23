import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { explanationSchema } from "./explain.js";

const TEMPERATURE = 0.2;
const MAX_OUTPUT_TOKENS = 500;
const TIMEOUT_MS = 20_000;

export interface LLMClient {
  complete(systemPrompt: string, userMessage: string): Promise<string>;
}

// Creates an LLMClient that calls the OpenAI Chat Completions API.
export function createOpenAIClient(apiKey: string, model: string): LLMClient {
  const openai = new OpenAI({ apiKey, timeout: TIMEOUT_MS, maxRetries: 0 });

  return {
    async complete(systemPrompt, userMessage) {
      const response = await openai.chat.completions.create({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
        temperature: TEMPERATURE,
        max_completion_tokens: MAX_OUTPUT_TOKENS,
        response_format: zodResponseFormat(explanationSchema, "explanation"),
      });
      return response.choices[0]?.message.content ?? "";
    },
  };
}
