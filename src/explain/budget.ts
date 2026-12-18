/** Rough average for English text and logs; good enough for budgeting, not billing. */
export const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Makes a log fit a token budget. CI failures are almost always at the end of the
 * log, so when trimming we keep the END and mark how much was cut from the start.
 */
export function fitLogToBudget(log: string, maxTokens: number): string {
  if (maxTokens <= 0) {
    throw new Error(`Token budget must be greater than 0 (got ${maxTokens})`);
  }

  const maxChars = maxTokens * CHARS_PER_TOKEN;
  if (log.length <= maxChars) {
    return log;
  }

  const truncatedChars = log.length - maxChars;
  return `[...truncated ${truncatedChars} chars]\n${log.slice(-maxChars)}`;
}
