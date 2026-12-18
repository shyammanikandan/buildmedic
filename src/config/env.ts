import { z } from "zod";

/** A required, non-empty environment variable. */
export const requiredString = z.string({ error: "is required" }).min(1, { error: "is required" });

/**
 * Validates environment variables against a Zod schema.
 * Empty strings count as missing. On failure, throws ONE error that lists every
 * missing or invalid variable (one entry per variable) and why, but never their values.
 */
export function parseEnv<T extends z.ZodType>(schema: T, env: NodeJS.ProcessEnv): z.infer<T> {
  const cleaned = Object.fromEntries(
    Object.entries(env).map(([key, value]) => [key, value === "" ? undefined : value]),
  );
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    // A variable can fail several rules (e.g. "-1.5" is neither an integer nor positive): report it once.
    const problems = new Map<string, string>();
    for (const issue of result.error.issues) {
      const name = issue.path.join(".");
      if (!problems.has(name)) {
        problems.set(name, `${name} ${issue.message}`);
      }
    }
    throw new Error(`Invalid configuration: ${[...problems.values()].join("; ")}`);
  }
  return result.data;
}
