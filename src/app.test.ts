import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";

const API_KEY = "test-api-key";
const LOG = "npm ERR! Test failed.";
const EXPLANATION = {
  category: "test_failure",
  cause: "A test failed.",
  fix: "Update the expected value.",
  confidence: "high",
};

// A fake LLM that always answers with EXPLANATION as JSON.
function fakeLlm() {
  return { complete: vi.fn(async () => JSON.stringify(EXPLANATION)) };
}

describe("createApp", () => {
  it("GET /health returns status ok", async () => {
    const app = createApp(fakeLlm(), API_KEY);

    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("POST /explain returns 401 without the right API key", async () => {
    const app = createApp(fakeLlm(), API_KEY);

    const res = await request(app).post("/explain").set("x-api-key", "wrong-key").send({ log: LOG });

    expect(res.status).toBe(401);
  });

  it("POST /explain returns 400 when the log is missing", async () => {
    const app = createApp(fakeLlm(), API_KEY);

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({});

    expect(res.status).toBe(400);
  });

  it("POST /explain returns the four fields for a valid answer", async () => {
    const app = createApp(fakeLlm(), API_KEY);

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({ log: LOG });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(EXPLANATION);
  });

  it("POST /explain returns 502 when the LLM call fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const llm = {
      complete: vi.fn(async () => {
        throw new Error("network down");
      }),
    };
    const app = createApp(llm, API_KEY);

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({ log: LOG });

    expect(res.status).toBe(502);
  });

  it("POST /explain returns 502 when both answers are invalid", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const llm = { complete: vi.fn(async () => "not JSON") };
    const app = createApp(llm, API_KEY);

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({ log: LOG });

    expect(res.status).toBe(502);
  });
});
