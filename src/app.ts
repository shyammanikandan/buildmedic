// Builds the Express "app" (routes and middleware) but does NOT start a server.
// Keeping it separate from listen() lets tests use the app directly.
import express from "express";

export const app = express();

// Health check: a simple route that says "the service is up".
app.get("/health", (_req, res) => {
  res.json({ status: "ok"          });
});
