import { openAIEnvSchema, type OpenAIConfig } from "../llm/openai-client.js";
import { parseEnv, requiredString } from "./env.js";

/** Every environment variable the server needs, validated together so all problems are reported at once. */
const serverEnvSchema = openAIEnvSchema.extend({
  BUILDMEDIC_API_KEY: requiredString,
});

export interface ServerConfig {
  /** Expected value of the x-api-key header. */
  apiKey: string;
  openAI: OpenAIConfig;
}

/** Throws one error listing every missing or invalid variable by name (never by value). */
export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = parseEnv(serverEnvSchema, env);
  return {
    apiKey: parsed.BUILDMEDIC_API_KEY,
    openAI: {
      apiKey: parsed.OPENAI_API_KEY,
      model: parsed.OPENAI_MODEL,
      timeoutMs: parsed.OPENAI_TIMEOUT_MS,
    },
  };
}
