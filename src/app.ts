import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { explainLog } from "./explain.js";
import type { LLMClient } from "./llm.js";

const explainBodySchema = z.object({
  log: z.string().trim().min(1),
});

// Builds the Express app with GET /health and POST /explain.
export function createApp(llm: LLMClient, apiKey: string) {
  const app = express();

  app.get("/health", (req, res) => {
    res.json({ status: "ok", uptime: process.uptime() });
  });

  app.post("/explain", (req, res, next) => {
    if (req.get("x-api-key") !== apiKey) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    next();
  });

  app.post("/explain", express.json({ limit: "200kb" }), async (req, res) => {
    const body = explainBodySchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Invalid request body" });
      return;
    }

    try {
      const explanation = await explainLog(llm, body.data.log);
      res.json({ explanation });
    } catch {
      console.error("explain: LLM call failed");
      res.status(502).json({ error: "Failed to generate explanation" });
    }
  });

  // Replaces Express's default error handler, which logs part of the request body.
  app.use((error: { status?: number }, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    res.status(error.status ?? 500).json({ error: "Request failed" });
  });

  return app;
}
