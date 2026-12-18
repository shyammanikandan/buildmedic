import { z } from "zod";
import type { OpenAIConfig } from "../llm/openai-client.js";

const DEFAULT_OPENAI_TIMEOUT_MS = 20_000;

const requiredString = z.string({ error: "is required" }).min(1, { error: "is required" });

/** Every environment variable the server needs, validated together so all problems are reported at once. */
const serverEnvSchema = z.object({
  OPENAI_API_KEY: requiredString,
  OPENAI_MODEL: requiredString,
  OPENAI_TIMEOUT_MS: z.coerce
    .number({ error: "must be a positive integer (milliseconds)" })
    .int({ error: "must be a positive integer (milliseconds)" })
    .positive({ error: "must be a positive integer (milliseconds)" })
    .default(DEFAULT_OPENAI_TIMEOUT_MS),
  BUILDMEDIC_API_KEY: requiredString,
});

export interface ServerConfig {
  /** Expected value of the x-api-key header. */
  apiKey: string;
  openAI: OpenAIConfig;
}

/**
 * Reads and validates the server's environment variables. Empty values count as missing.
 * On failure, throws one error listing every missing or invalid variable once, by name and
 * never by value (a variable can break several rules, e.g. "-1.5" is neither an integer nor positive).
 */
export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const cleaned: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    cleaned[key] = value === "" ? undefined : value;
  }

  const result = serverEnvSchema.safeParse(cleaned);
  if (!result.success) {
    const problems = new Map<string, string>();
    for (const issue of result.error.issues) {
      const name = issue.path.join(".");
      if (!problems.has(name)) {
        problems.set(name, `${name} ${issue.message}`);
      }
    }
    throw new Error(`Invalid configuration: ${[...problems.values()].join("; ")}`);
  }

  const parsed = result.data;
  return {
    apiKey: parsed.BUILDMEDIC_API_KEY,
    openAI: {
      apiKey: parsed.OPENAI_API_KEY,
      model: parsed.OPENAI_MODEL,
      timeoutMs: parsed.OPENAI_TIMEOUT_MS,
    },
  };
}
