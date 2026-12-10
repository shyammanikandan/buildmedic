import type { Logger } from "pino";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const app = createApp(
  {
    port: 0,
    githubWebhookSecret: "test-secret",
    githubToken: "test-token",
    openaiApiKey: "test-key",
    openaiModel: "test-model",
  },
  {
    github: { fetchFailedJobLogs: vi.fn() },
    explain: vi.fn(),
    logger: { info: vi.fn(), error: vi.fn() } as unknown as Logger,
  },
);

describe("GET /health", () => {
  it("returns 200 with { status: 'ok' }", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});
