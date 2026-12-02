import { createHmac } from "node:crypto";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const TEST_SECRET = "test-secret";
const app = createApp({ port: 0, githubWebhookSecret: TEST_SECRET });

// Signs a body the same way GitHub does: "sha256=" + HMAC-SHA256 hex of the raw bytes.
function sign(body: string, secret: string): string {
  return "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
}

function workflowRunBody(conclusion: string): string {
  return JSON.stringify({
    action: "completed",
    workflow_run: { id: 12345, conclusion },
  });
}

// Sends the body as an exact string, so the bytes we signed are the bytes the server gets.
function postWebhook(body: string, signature?: string, event = "workflow_run") {
  const req = request(app)
    .post("/webhooks/github")
    .set("Content-Type", "application/json")
    .set("X-GitHub-Event", event);
  if (signature) req.set("X-Hub-Signature-256", signature);
  return req.send(body);
}

describe("POST /webhooks/github", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 202 and logs the run id for a failed workflow_run with a valid signature", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const body = workflowRunBody("failure");

    const response = await postWebhook(body, sign(body, TEST_SECRET));

    expect(response.status).toBe(202);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("12345"));
  });

  it("returns 204 for a successful workflow_run with a valid signature", async () => {
    const body = workflowRunBody("success");

    const response = await postWebhook(body, sign(body, TEST_SECRET));

    expect(response.status).toBe(204);
  });

  it("returns 204 for a git event push with a valid signature", async () => {
    const body = workflowRunBody("failure");

    const response = await postWebhook(body, sign(body, TEST_SECRET), "push");

    expect(response.status).toBe(204);
  });

  it("returns 401 for an invalid signature", async () => {
    const body = workflowRunBody("failure");

    const response = await postWebhook(body, sign(body, "wrong-secret"));

    expect(response.status).toBe(401);
  });

  it("returns 401 when the signature header is missing", async () => {
    const response = await postWebhook(workflowRunBody("failure"));

    expect(response.status).toBe(401);
  });
});
