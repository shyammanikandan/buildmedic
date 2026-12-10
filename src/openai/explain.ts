import type OpenAI from "openai";

const systemPrompt =
  "You are a CI expert. Read this GitHub Actions log. Explain in 2-3 sentences why the build failed and how to fix it.";

// Returns the last maxLines lines of a log (trailing blank lines ignored).
export function getLogTail(log: string, maxLines: number): string {
  if (maxLines <= 0) {
    return "";
  }
  return log.trimEnd().split("\n").slice(-maxLines).join("\n");
}

// Asks the LLM why the build failed, using the last 200 lines of the log; errors are not caught.
export async function explainFailure(openai: OpenAI, model: string, log: string): Promise<string> {
  const response = await openai.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: getLogTail(log, 200) },
    ],
  });
  return response.choices[0].message.content ?? "";
}
