import { verify } from "@octokit/webhooks-methods";
import { z } from "zod";

const workflowRunSchema = z.object({
  action: z.string(),
  repository: z.object({ full_name: z.string() }),
  workflow_run: z.object({
    id: z.number(),
    conclusion: z.string().nullable(),
    pull_requests: z.array(z.object({ number: z.number() })),
  }),
});

export type WorkflowRunEvent = z.infer<typeof workflowRunSchema>;

// Checks that GitHub signed this body with our secret.
export async function isValidSignature(secret: string, body: string, signature: string | undefined) {
  if (!body || !signature) return false; // verify() throws if either is empty
  return verify(secret, body, signature);
}

// Returns undefined if the body isn't a valid workflow_run payload.
export function parseWorkflowRun(body: string): WorkflowRunEvent | undefined {
  try {
    return workflowRunSchema.parse(JSON.parse(body));
  } catch {
    return undefined;
  }
}

export function isFailedPullRequestRun(event: WorkflowRunEvent) {
  const run = event.workflow_run;
  return event.action === "completed" && run.conclusion === "failure" && run.pull_requests.length > 0;
}

// Runs in the background, after GitHub got its reply.
export async function handleFailedRun(event: WorkflowRunEvent) {
  const run = event.workflow_run;
  console.log(`webhook: ${event.repository.full_name} run ${run.id} failed on PR #${run.pull_requests[0]?.number}`);
}
