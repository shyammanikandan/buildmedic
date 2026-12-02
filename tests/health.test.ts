// supertest sends requests straight to the app in memory, so no real port is opened.
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const app = createApp(
  { port: 0, githubWebhookSecret: "test-secret", githubToken: "test-token" },
  { github: { fetchFailedJobLogs: vi.fn() } },
);

describe("GET /health", () => {
  it("returns 200 with { status: 'ok' }", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});
