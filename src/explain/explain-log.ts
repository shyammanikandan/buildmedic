import type { ChatMessage, LLMClient } from "../llm/types.js";
import { fitLogToBudget } from "./budget.js";
import { PROMPT_VERSION, SYSTEM_PROMPT } from "./prompt.js";

/** Max log size sent to the LLM (~32 KB). Keeps cost and latency low; the end of the log is kept. */
export const LOG_TOKEN_BUDGET = 8_000;
/** Low temperature: we want consistent, factual explanations, not creativity. */
export const EXPLAIN_TEMPERATURE = 0.2;
/** Enough for 3–4 sentences plus a "Fix:" line. */
export const EXPLAIN_MAX_OUTPUT_TOKENS = 300;

export interface Explanation {
  explanation: string;
  usage: { inputTokens: number; outputTokens: number };
  model: string;
  promptVersion: string;
}

/** Stops a log from closing the <log> tag early and smuggling text outside the data block. */
function neutraliseLogTags(log: string): string {
  return log.replaceAll("</log>", "<\\/log>");
}

/** Trims the log to the token budget, wraps it in <log> tags and asks the LLM to explain the failure. */
export async function explainLog(client: LLMClient, log: string): Promise<Explanation> {
  const fittedLog = neutraliseLogTags(fitLogToBudget(log, LOG_TOKEN_BUDGET));

  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `<log>\n${fittedLog}\n</log>` },
  ];

  const result = await client.complete(messages, {
    temperature: EXPLAIN_TEMPERATURE,
    maxOutputTokens: EXPLAIN_MAX_OUTPUT_TOKENS,
  });

  return {
    explanation: result.text,
    usage: { inputTokens: result.inputTokens, outputTokens: result.outputTokens },
    model: client.model,
    promptVersion: PROMPT_VERSION,
  };
}
