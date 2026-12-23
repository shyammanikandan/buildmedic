import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { explainLog } from "./explain.js";
import {
  type GitHubClient,
  handleFailedRun,
  isFailedPullRequestRun,
  isValidSignature,
  parseWorkflowRun,
} from "./github.js";
import type { LLMClient } from "./llm.js";

const explainBodySchema = z.object({
  log: z.string().trim().min(1),
});

// Builds the Express app with GET /health, POST /explain and POST /webhooks/github.
export function createApp(llm: LLMClient, github: GitHubClient, apiKey: string, webhookSecret: string) {
  const app = express();
  const seenDeliveries = new Set<string>();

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
      res.json(explanation);
    } catch {
      console.error("explain: LLM call failed");
      res.status(502).json({ error: "Failed to generate explanation" });
    }
  });

  app.post("/webhooks/github", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
    const body = req.body?.toString() ?? "";

    if (!(await isValidSignature(webhookSecret, body, req.get("x-hub-signature-256")))) {
      res.status(401).json({ error: "Invalid signature" });
      return;
    }

    if (req.get("x-github-event") !== "workflow_run") {
      res.json({ status: "ignored" });
      return;
    }

    const event = parseWorkflowRun(body);
    if (!event) {
      res.status(400).json({ error: "Invalid payload" });
      return;
    }

    const deliveryId = req.get("x-github-delivery") ?? "";
    if (!isFailedPullRequestRun(event) || seenDeliveries.has(deliveryId)) {
      res.json({ status: "ignored" });
      return;
    }

    seenDeliveries.add(deliveryId);
    res.status(202).json({ status: "accepted" });

    handleFailedRun(github, llm, event).catch(() => {
      seenDeliveries.delete(deliveryId); // so "Redeliver" on GitHub can try again
      console.error(`webhook: handling run ${event.workflow_run.id} failed`);
    });
  });

  // Replaces Express's default error handler, which logs part of the request body.
  app.use((error: { status?: number }, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    res.status(error.status ?? 500).json({ error: "Request failed" });
  });

  return app;
}
