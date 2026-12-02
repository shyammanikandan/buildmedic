// Builds the Express "app" (routes and middleware) but does NOT start a server.
// Keeping it separate from listen() lets tests use the app directly.
import express, { type Express } from "express";
import type { AppConfig } from "./config.js";
import { createGithubWebhookRouter } from "./webhooks/github.js";

export function createApp(config: AppConfig): Express {
  const app = express();

  // ORDER MATTERS: the webhook route reads the raw body itself, so it must be
  // registered BEFORE express.json(), which would otherwise consume the bytes.
  app.use(createGithubWebhookRouter(config.githubWebhookSecret));

  // Every other route gets normal JSON body parsing.
  app.use(express.json());

  // Health check: a simple route that says "the service is up".
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  return app;
}
