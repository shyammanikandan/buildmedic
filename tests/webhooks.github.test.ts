import { createHmac } from "node:crypto";
import type { Logger } from "pino";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { processFailedWorkflowRun } from "../src/webhooks/github.js";

const TEST_SECRET = "test-secret";
const failedRun = { runId: 12345, owner: "octo", repo: "repo" };
const github = { fetchFailedJobLogs: vi.fn().mockResolvedValue([]) };
const explain = vi.fn().mockResolvedValue({ cause: "c", fix: "f", confidence: "low" });
const logger = { info: vi.fn(), error: vi.fn() };
const deps = { github, explain, logger: logger as unknown as Logger };
const app = createApp(
  {
    port: 0,
    githubWebhookSecret: TEST_SECRET,
    githubToken: "test-token",
    openaiApiKey: "test-key",
    openaiModel: "test-model",
  },
  deps,
);

// Signs a body the same way GitHub does: "sha256=" + HMAC-SHA256 hex of the raw bytes.
function sign(body: string, secret: string): string {
  return "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
}

// Builds a completed workflow_run payload with the given conclusion.
function workflowRunBody(conclusion: string): string {
  return JSON.stringify({
    action: "completed",
    workflow_run: { id: 12345, conclusion },
    repository: { name: "repo", owner: { login: "octo" } },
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

afterEach(() => {
  vi.clearAllMocks();
});

describe("POST /webhooks/github", () => {
  it("returns 202, logs the run id and fetches logs for a failed workflow_run with a valid signature", async () => {
    const body = workflowRunBody("failure");

    const response = await postWebhook(body, sign(body, TEST_SECRET));

    expect(response.status).toBe(202);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ runId: 12345 }),
      "Received failed workflow run",
    );
    expect(github.fetchFailedJobLogs).toHaveBeenCalledWith("octo", "repo", 12345);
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

describe("processFailedWorkflowRun", () => {
  it("sends the redacted log, not the raw log, to explain", async () => {
    const token = "ghp_" + "a".repeat(36);
    github.fetchFailedJobLogs.mockResolvedValueOnce([
      { jobId: 1, jobName: "test", log: `Error: bad token ${token}` },
    ]);

    await processFailedWorkflowRun(deps, failedRun);

    expect(explain).toHaveBeenCalledWith("Error: bad token [REDACTED:github_token]");
    expect(explain).not.toHaveBeenCalledWith(expect.stringContaining(token));
  });

  it("logs the explanation for each failed job", async () => {
    github.fetchFailedJobLogs.mockResolvedValueOnce([
      { jobId: 1, jobName: "test", log: "npm ERR! missing script" },
    ]);
    const explanation = {
      cause: "Missing dependency X.",
      fix: "Run npm install.",
      confidence: "high",
    };
    explain.mockResolvedValueOnce(explanation);

    await processFailedWorkflowRun(deps, failedRun);

    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ jobName: "test", explanation }),
      "Explained failed job",
    );
  });

  it("logs the error without throwing when explain throws", async () => {
    github.fetchFailedJobLogs.mockResolvedValueOnce([
      { jobId: 1, jobName: "test", log: "some log" },
    ]);
    explain.mockRejectedValueOnce(new Error("OpenAI is down"));

    await expect(processFailedWorkflowRun(deps, failedRun)).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ runId: 12345, error: "OpenAI is down" }),
      "Failed to process workflow run",
    );
  });

  it("logs the error without throwing when the GitHub API throws", async () => {
    github.fetchFailedJobLogs.mockRejectedValueOnce(new Error("GitHub is down"));

    await expect(processFailedWorkflowRun(deps, failedRun)).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ runId: 12345, error: "GitHub is down" }),
      "Failed to process workflow run",
    );
  });
});
