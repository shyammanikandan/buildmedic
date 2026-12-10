import { z } from "zod";

const requiredString = z.string({ error: "is required" }).trim().min(1, "is required");

const envSchema = z
  .object({
    PORT: z.coerce.number().default(3000),
    GITHUB_WEBHOOK_SECRET: requiredString,
    GITHUB_TOKEN: requiredString,
    OPENAI_API_KEY: requiredString,
    OPENAI_MODEL: requiredString.default("gpt-4o-mini"),
  })
  .transform((env) => ({
    port: env.PORT,
    githubWebhookSecret: env.GITHUB_WEBHOOK_SECRET,
    githubToken: env.GITHUB_TOKEN,
    openaiApiKey: env.OPENAI_API_KEY,
    openaiModel: env.OPENAI_MODEL,
  }));

export type AppConfig = z.infer<typeof envSchema>;

// Reads settings from environment variables and throws a clear error if any are missing.
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables (copy .env.example to .env and set them):\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
