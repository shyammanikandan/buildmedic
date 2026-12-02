// Receives GitHub webhooks. Order of work for every request:
//   1. read the RAW bytes  →  2. verify the signature  →  3. parse JSON  →  4. look at fields
import { createHmac, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";

/**
 * Checks GitHub's X-Hub-Signature-256 header ("sha256=<hex>") against an
 * HMAC-SHA256 of the exact raw body bytes, using our shared secret.
 */
export function verifyGithubSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader) return false;

  const expected = "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(signatureHeader, "utf8");

  // timingSafeEqual throws if lengths differ, so check that first.
  if (expectedBuf.length !== receivedBuf.length) return false;

  // Constant-time compare: takes the same time whether 1 or all characters match,
  // so attackers can't guess the signature by measuring response times.
  return timingSafeEqual(expectedBuf, receivedBuf);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Returns the workflow run id if this payload is a completed, failed workflow run.
 * Otherwise returns null. We check the shape ourselves instead of trusting it.
 */
export function getFailedWorkflowRunId(payload: unknown): number | null {
  if (!isObject(payload) || payload.action !== "completed") return null;

  const run = payload.workflow_run;
  if (!isObject(run) || run.conclusion !== "failure") return null;

  return typeof run.id === "number" ? run.id : null;
}

/** Placeholder for real processing (fetching logs etc.) in a later step. */
export function handleFailedWorkflowRun(runId: number): void {
  console.log(`Received failed workflow run: ${runId}`);
}

export function createGithubWebhookRouter(secret: string): Router {
  const router = Router();

  router.post(
    "/webhooks/github",
    // Keep the body as raw bytes (a Buffer) for THIS route only. "*/*" means we get
    // raw bytes whatever Content-Type is claimed, so nothing can skip verification.
    express.raw({ type: "*/*", limit: "1mb" }),
    (req, res) => {
      // If the request had no body at all, use an empty Buffer.
      const body: unknown = req.body;
      const rawBody = Buffer.isBuffer(body) ? body : Buffer.alloc(0);

      // 1. Verify BEFORE parsing: until this passes, the body is untrusted.
      if (!verifyGithubSignature(rawBody, req.get("X-Hub-Signature-256"), secret)) {
        res.status(401).json({ error: "invalid signature" });
        return;
      }

      // 2. Now it's safe to parse.
      let payload: unknown;
      try {
        payload = JSON.parse(rawBody.toString("utf8"));
      } catch {
        res.status(400).json({ error: "body must be JSON" });
        return;
      }

      // 3. Only care about failed, completed workflow runs.
      const runId =
        req.get("X-GitHub-Event") === "workflow_run" ? getFailedWorkflowRunId(payload) : null;

      if (runId === null) {
        res.sendStatus(204); // Valid, but not something we act on.
        return;
      }

      // 4. Reply first (GitHub wants a fast answer), then do the work.
      res.sendStatus(202);
      handleFailedWorkflowRun(runId);
    },
  );

  return router;
}
