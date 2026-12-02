// Reads settings from environment variables in ONE place, and fails early
// with a clear message if something required is missing.

export interface AppConfig {
  port: number;
  githubWebhookSecret: string;
}

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  // Treat an empty or whitespace-only value as missing (.env.example ships it empty).
  const githubWebhookSecret = env.GITHUB_WEBHOOK_SECRET?.trim();
  if (!githubWebhookSecret) {
    throw new Error("Missing GITHUB_WEBHOOK_SECRET. Copy .env.example to .env and set it.");
  }

  return {
    port: Number(env.PORT ?? 3000),
    githubWebhookSecret,
  };
}
