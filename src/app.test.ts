import { sign } from "@octokit/webhooks-methods";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";

const API_KEY = "test-api-key";
const WEBHOOK_SECRET = "test-webhook-secret";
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

// A fake GitHub client that always finds one failed job.
function fakeGitHub() {
  return {
    getFailedJob: vi.fn(async () => ({ name: "checks", log: LOG, failedJobs: 1 })),
    postComment: vi.fn(async () => {}),
  };
}

// Sends a signed workflow_run webhook, as GitHub does.
async function sendWebhook(app: ReturnType<typeof createApp>, conclusion: string, pullRequests: { number: number }[]) {
  const body = JSON.stringify({
    action: "completed",
    repository: { full_name: "example-org/orders-api" },
    workflow_run: { id: 123, conclusion, pull_requests: pullRequests },
  });

  return request(app)
    .post("/webhooks/github")
    .set("content-type", "application/json")
    .set("x-github-event", "workflow_run")
    .set("x-github-delivery", "delivery-1")
    .set("x-hub-signature-256", await sign(WEBHOOK_SECRET, body))
    .send(body);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createApp", () => {
  it("GET /health returns status ok", async () => {
    const app = createApp(fakeLlm(), fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("POST /explain returns 401 without the right API key", async () => {
    const app = createApp(fakeLlm(), fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await request(app).post("/explain").set("x-api-key", "wrong-key").send({ log: LOG });

    expect(res.status).toBe(401);
  });

  it("POST /explain returns 400 when the log is missing", async () => {
    const app = createApp(fakeLlm(), fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({});

    expect(res.status).toBe(400);
  });

  it("POST /explain returns the four fields for a valid answer", async () => {
    const app = createApp(fakeLlm(), fakeGitHub(), API_KEY, WEBHOOK_SECRET);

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
    const app = createApp(llm, fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({ log: LOG });

    expect(res.status).toBe(502);
  });

  it("POST /explain returns 502 when both answers are invalid", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const llm = { complete: vi.fn(async () => "not JSON") };
    const app = createApp(llm, fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await request(app).post("/explain").set("x-api-key", API_KEY).send({ log: LOG });

    expect(res.status).toBe(502);
  });

  it("POST /webhooks/github returns 401 for a wrong signature", async () => {
    const app = createApp(fakeLlm(), fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await request(app)
      .post("/webhooks/github")
      .set("content-type", "application/json")
      .set("x-hub-signature-256", await sign("wrong-secret", "{}"))
      .send("{}");

    expect(res.status).toBe(401);
  });

  it("POST /webhooks/github returns 200 and ignores a successful run", async () => {
    const app = createApp(fakeLlm(), fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await sendWebhook(app, "success", [{ number: 7 }]);

    expect(res.status).toBe(200);
  });

  it("POST /webhooks/github returns 200 and ignores a failed run without a pull request", async () => {
    const app = createApp(fakeLlm(), fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await sendWebhook(app, "failure", []);

    expect(res.status).toBe(200);
  });

  it("POST /webhooks/github returns 202 for a failed run on a pull request", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const app = createApp(fakeLlm(), fakeGitHub(), API_KEY, WEBHOOK_SECRET);

    const res = await sendWebhook(app, "failure", [{ number: 7 }]);

    expect(res.status).toBe(202);
  });

  it("POST /webhooks/github handles the same delivery only once", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const github = fakeGitHub();
    const app = createApp(fakeLlm(), github, API_KEY, WEBHOOK_SECRET);

    const first = await sendWebhook(app, "failure", [{ number: 7 }]);
    const second = await sendWebhook(app, "failure", [{ number: 7 }]);

    expect(first.status).toBe(202);
    expect(second.status).toBe(200);
    expect(github.getFailedJob).toHaveBeenCalledTimes(1);
  });

  it("POST /webhooks/github tries a delivery again after handling it failed", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const github = fakeGitHub();
    github.getFailedJob.mockRejectedValueOnce(new Error("GitHub is down"));
    const app = createApp(fakeLlm(), github, API_KEY, WEBHOOK_SECRET);

    const first = await sendWebhook(app, "failure", [{ number: 7 }]);
    const second = await sendWebhook(app, "failure", [{ number: 7 }]);

    expect(first.status).toBe(202);
    expect(second.status).toBe(202);
    expect(github.getFailedJob).toHaveBeenCalledTimes(2);
  });
});
