import OpenAI from "openai";
import type { AppConfig } from "../config.js";

// Builds the OpenAI SDK client from config; this is the only place the API key is used.
export function createOpenaiClient(config: AppConfig): OpenAI {
  return new OpenAI({ apiKey: config.openaiApiKey, maxRetries: 2, timeout: 30_000 });
}
