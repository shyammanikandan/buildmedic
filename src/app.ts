import express, { type Express } from "express";
import type OpenAI from "openai";
import type { AppConfig } from "./config.js";
import type { GithubClient } from "./github/client.js";
import { createGithubWebhookHandler } from "./webhooks/github.js";

// Builds the Express app; the webhook route reads the raw body, so it goes before express.json().
export function createApp(
  config: AppConfig,
  deps: { github: GithubClient; openai: OpenAI },
): Express {
  const app = express();

  app.post(
    "/webhooks/github",
    express.raw({ type: "*/*", limit: "1mb" }),
    createGithubWebhookHandler(config.githubWebhookSecret, deps.github),
  );

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  return app;
}
