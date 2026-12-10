import type OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";

export const explanationSchema = z.object({
  cause: z.string(),
  fix: z.string(),
  confidence: z.enum(["low", "medium", "high"]),
});

export type Explanation = z.infer<typeof explanationSchema>;

const systemPrompt =
  "You are a CI expert. Read this GitHub Actions log. Explain why the build failed, how to fix it, and how confident you are (low, medium or high).";

// Returns the last maxLines lines of a log (trailing blank lines ignored).
export function getLogTail(log: string, maxLines: number): string {
  if (maxLines <= 0) {
    return "";
  }
  return log.trimEnd().split("\n").slice(-maxLines).join("\n");
}

// Asks the LLM why the build failed (last 200 log lines) and returns { cause, fix, confidence }; throws on refusal or missing result.
export async function explainFailure(
  openai: OpenAI,
  model: string,
  log: string,
): Promise<Explanation> {
  const response = await openai.chat.completions.parse({
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: getLogTail(log, 200) },
    ],
    response_format: zodResponseFormat(explanationSchema, "explanation"),
  });

  const { parsed, refusal } = response.choices[0].message;
  if (refusal) {
    throw new Error(`Model refused to explain the failure: ${refusal}`);
  }
  if (!parsed) {
    throw new Error("Model returned no parsed explanation");
  }
  return parsed;
}
