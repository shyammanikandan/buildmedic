import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { FakeLLMClient } from "./test/fake-llm-client.js";

describe("createApp", () => {
  const app = createApp({ llmClient: new FakeLLMClient(), apiKey: "test-api-key" });

  it("GET /health returns 200 with status ok", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("GET /health returns uptime as a number", async () => {
    const res = await request(app).get("/health");

    expect(typeof res.body.uptime).toBe("number");
  });

  it("returns 404 for an unknown route", async () => {
    const res = await request(app).get("/does-not-exist");

    expect(res.status).toBe(404);
  });
});
