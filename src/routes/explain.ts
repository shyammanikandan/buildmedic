import { Router } from "express";
import { z } from "zod";
import { explainLog } from "../explain/explain-log.js";
import type { LLMClient } from "../llm/types.js";

/** Largest log accepted by POST /explain (also used as the JSON body limit). */
export const MAX_LOG_BYTES = 200 * 1024;

const explainBodySchema = z.object({
  log: z
    .string()
    .refine((log) => log.trim().length > 0, { error: "log must not be empty" })
    .refine((log) => Buffer.byteLength(log, "utf8") <= MAX_LOG_BYTES, {
      error: `log must be at most ${MAX_LOG_BYTES} bytes`,
    }),
});

/** Short, safe description of an error for logs: class name and HTTP status only, never the message. */
function describeError(error: unknown): string {
  const name = error instanceof Error ? error.name : typeof error;
  const status =
    typeof error === "object" && error !== null && "status" in error && typeof error.status === "number"
      ? `, status ${error.status}`
      : "";
  return `${name}${status}`;
}

export function createExplainRouter(llmClient: LLMClient): Router {
  const router = Router();

  router.post("/", async (req, res) => {
    const parsed = explainBodySchema.safeParse(req.body);
    if (!parsed.success) {
      // Never echo the input back.
      res.status(400).json({ error: "Invalid request body" });
      return;
    }

    try {
      const result = await explainLog(llmClient, parsed.data.log);
      res.status(200).json(result);
    } catch (error) {
      // Don't log the error message, the log content or any key: only what kind of failure it was.
      console.error(`explain: LLM call failed (${describeError(error)})`);
      res.status(502).json({ error: "Failed to generate explanation" });
    }
  });

  return router;
}
