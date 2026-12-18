import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { FAKE_REPLY, FakeLLMClient } from "../test/fake-llm-client.js";
import { PROMPT_VERSION } from "../explain/prompt.js";
import { MAX_LOG_BYTES } from "./explain.js";

const API_KEY = "test-api-key-123";
const LOG = "Error: Cannot find module 'left-pad'";

function setup(client = new FakeLLMClient()) {
  return { client, app: createApp({ llmClient: client, apiKey: API_KEY }) };
}

describe("POST /explain", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 401 without an API key", async () => {
    const { app, client } = setup();

    const res = await request(app).post("/explain").send({ log: LOG });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
    expect(client.calls).toHaveLength(0);
  });

  it("returns 401 with a wrong API key", async () => {
    const { app, client } = setup();

    const res = await request(app).post("/explain").set("x-api-key", "test-api-key-124").send({ log: LOG });

    expect(res.status).toBe(401);
    expect(client.calls).toHaveLength(0);
  });

  it("returns 401 with a wrong API key of a different length", async () => {
    const { app } = setup();

    const res = await request(app).post("/explain").set("x-api-key", "short").send({ log: LOG });

    expect(res.status).toBe(401);
  });

  it("returns 400 for an empty log", async () => {
    const { app, client } = setup();

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({ log: "   " });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid request body" });
    expect(client.calls).toHaveLength(0);
  });

  it("returns 400 when log is missing", async () => {
    const { app } = setup();

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({});

    expect(res.status).toBe(400);
  });

  it("returns 413 when the body is larger than the limit", async () => {
    const { app } = setup();

    const res = await request(app)
      .post("/explain")
      .set("x-api-key", API_KEY)
      .send({ log: "x".repeat(MAX_LOG_BYTES + 1) });

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: "Payload too large" });
  });

  it("returns 200 with the explanation for a valid key and log", async () => {
    const { app, client } = setup();

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({ log: LOG });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      explanation: FAKE_REPLY.text,
      usage: { inputTokens: FAKE_REPLY.inputTokens, outputTokens: FAKE_REPLY.outputTokens },
      model: "fake-model",
      promptVersion: PROMPT_VERSION,
    });
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0]!.messages[1]!.content).toContain(LOG);
  });

  it("returns 502 with a generic message when the LLM call fails, without leaking details", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = new FakeLLMClient(undefined, new Error(`upstream exploded: sk-secret ${LOG}`));
    const { app } = setup(failing);

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({ log: LOG });

    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: "Failed to generate explanation" });
    expect(res.text).not.toContain(LOG);
    expect(res.text).not.toContain("sk-secret");
    const logged = errorSpy.mock.calls.flat().join(" ");
    expect(logged).not.toContain(LOG);
    expect(logged).not.toContain("sk-secret");
  });
});
