import { createHmac, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import type { Logger } from "pino";
import { z } from "zod";
import type { GithubClient } from "../github/client.js";
import type { Explanation } from "../openai/explain.js";
import { redactSecrets } from "../redact.js";

export interface WebhookDeps {
  github: GithubClient;
  explain: (log: string) => Promise<Explanation>;
  logger: Logger;
}

const failedWorkflowRunSchema = z
  .object({
    action: z.literal("completed"),
    workflow_run: z.object({ id: z.number(), conclusion: z.literal("failure") }),
    repository: z.object({ name: z.string(), owner: z.object({ login: z.string() }) }),
  })
  .transform((payload) => ({
    runId: payload.workflow_run.id,
    owner: payload.repository.owner.login,
    repo: payload.repository.name,
  }));

export type FailedWorkflowRun = z.infer<typeof failedWorkflowRunSchema>;

// Checks the X-Hub-Signature-256 header against an HMAC of the raw body. Lengths are
// compared first because timingSafeEqual throws on different lengths; timingSafeEqual
// takes the same time however many characters match, so timing leaks nothing.
export function verifyGithubSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader) return false;

  const expected = "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(signatureHeader, "utf8");

  if (expectedBuf.length !== receivedBuf.length) return false;

  return timingSafeEqual(expectedBuf, receivedBuf);
}

// Fetches a failed run's job logs, redacts secrets, asks the LLM to explain each one and logs it; never rejects.
export async function processFailedWorkflowRun(
  { github, explain, logger }: WebhookDeps,
  { runId, owner, repo }: FailedWorkflowRun,
): Promise<void> {
  try {
    logger.info({ runId, owner, repo }, "Received failed workflow run");

    const jobLogs = (await github.fetchFailedJobLogs(owner, repo, runId)).map((job) => ({
      ...job,
      log: redactSecrets(job.log),
    }));
    for (const { jobName, log } of jobLogs) {
      const explanation = await explain(log);
      logger.info({ runId, jobName, explanation }, "Explained failed job");
    }
  } catch (error) {
    logger.error(
      { runId, error: error instanceof Error ? error.message : error },
      "Failed to process workflow run",
    );
  }
}

// Handles a GitHub webhook: verify the raw body, parse it, then reply 202 for failed runs or 204 otherwise.
export function createGithubWebhookHandler(secret: string, deps: WebhookDeps): RequestHandler {
  return (req, res) => {
    const body: unknown = req.body;
    const rawBody = Buffer.isBuffer(body) ? body : Buffer.alloc(0);

    if (!verifyGithubSignature(rawBody, req.get("X-Hub-Signature-256"), secret)) {
      res.status(401).json({ error: "invalid signature" });
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
      res.status(400).json({ error: "body must be JSON" });
      return;
    }

    const failedRun = failedWorkflowRunSchema.safeParse(payload);
    if (req.get("X-GitHub-Event") !== "workflow_run" || !failedRun.success) {
      res.sendStatus(204);
      return;
    }

    res.sendStatus(202);
    void processFailedWorkflowRun(deps, failedRun.data);
  };
}
