// Reads settings from environment variables in ONE place, and fails early
// with a clear message if something required is missing.

export interface AppConfig {
  port: number;
  githubWebhookSecret: string;
  githubToken: string;
}

// Returns the variable's value, or throws a clear error if it's missing.
// An empty or whitespace-only value counts as missing (.env.example ships them empty).
function requireEnv(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Missing ${name}. Copy .env.example to .env and set it.`);
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  return {
    port: Number(env.PORT ?? 3000),
    githubWebhookSecret: requireEnv(env, "GITHUB_WEBHOOK_SECRET"),
    githubToken: requireEnv(env, "GITHUB_TOKEN"),
  };
}
