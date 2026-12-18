import express, { type ErrorRequestHandler, type Express } from "express";
import { requireApiKey } from "./auth/api-key.js";
import type { LLMClient } from "./llm/types.js";
import { createExplainRouter, MAX_LOG_BYTES } from "./routes/explain.js";

export interface AppDependencies {
  llmClient: LLMClient;
  /** Expected value of the x-api-key header for protected routes. */
  apiKey: string;
}

/** Turns body-parser and unexpected errors into short JSON responses (no stack traces, no request data). */
const jsonErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  let type: unknown;
  if (typeof error === "object" && error !== null && "type" in error) {
    type = error.type;
  }
  if (type === "entity.too.large") {
    res.status(413).json({ error: "Payload too large" });
    return;
  }
  if (type === "entity.parse.failed") {
    res.status(400).json({ error: "Invalid JSON body" });
    return;
  }
  console.error(`Unhandled error (${error instanceof Error ? error.name : typeof error})`);
  res.status(500).json({ error: "Internal server error" });
};

/**
 * Builds the Express app with GET /health and POST /explain. On /explain the API key is checked
 * before the body is parsed, so unauthenticated callers can't make us parse large bodies.
 */
export function createApp({ llmClient, apiKey }: AppDependencies): Express {
  const app = express();

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok", uptime: process.uptime() });
  });

  app.use(
    "/explain",
    requireApiKey(apiKey),
    express.json({ limit: MAX_LOG_BYTES }),
    createExplainRouter(llmClient),
  );

  app.use(jsonErrorHandler);

  return app;
}
