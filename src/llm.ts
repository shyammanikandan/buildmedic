import OpenAI from "openai";

const TEMPERATURE = 0.2;
const MAX_OUTPUT_TOKENS = 300;
const TIMEOUT_MS = 20_000;

export interface LLMClient {
  complete(systemPrompt: string, userMessage: string): Promise<string>;
}

// Creates an LLMClient that calls the OpenAI Chat Completions API.
export function createOpenAIClient(apiKey: string, model: string): LLMClient {
  const openai = new OpenAI({ apiKey, timeout: TIMEOUT_MS });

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
      });
      return response.choices[0]?.message.content ?? "";
    },
  };
}
