import { Octokit } from "@octokit/rest";
import { verify } from "@octokit/webhooks-methods";
import { z } from "zod";
import { type Explanation, explainLog } from "./explain.js";
import type { LLMClient } from "./llm.js";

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

export interface FailedJob {
  name: string;
  log: string;
  failedJobs: number;
}

export interface GitHubClient {
  getFailedJob(repository: string, runId: number): Promise<FailedJob | undefined>;
  postComment(repository: string, prNumber: number, body: string): Promise<void>;
}

// Creates a GitHubClient that calls the GitHub REST API.
export function createGitHubClient(token: string): GitHubClient {
  const octokit = new Octokit({ auth: token });

  return {
    async getFailedJob(repository, runId) {
      const [owner = "", repo = ""] = repository.split("/");

      const jobs = await octokit.rest.actions.listJobsForWorkflowRun({ owner, repo, run_id: runId, per_page: 100 });
      const failed = jobs.data.jobs.filter((job) => job.conclusion === "failure");
      const first = failed[0];
      if (!first) return undefined;

      const response = await octokit.rest.actions.downloadJobLogsForWorkflowRun({ owner, repo, job_id: first.id });
      const log: unknown = response.data;
      if (typeof log !== "string" || !log) throw new Error("GitHub returned no log");

      return { name: first.name, log, failedJobs: failed.length };
    },

    async postComment(repository, prNumber, body) {
      const [owner = "", repo = ""] = repository.split("/");
      await octokit.rest.issues.createComment({ owner, repo, issue_number: prNumber, body });
    },
  };
}

// Adds a zero-width space after every @, so the text can't notify people.
function stopMentions(text: string) {
  return text.replaceAll("@", "@\u200b");
}

// Builds the Markdown comment for the pull request.
export function buildComment(repository: string, runId: number, job: FailedJob, explanation: Explanation) {
  const { category, cause, fix, confidence } = explanation;

  const parts = [
    "### BuildMedic: build failed",
    `**Job:** ${stopMentions(job.name)}\n**Category:** ${category} · **Confidence:** ${confidence}`,
  ];
  if (job.failedJobs > 1) parts.push(`${job.failedJobs} jobs failed. This explains the first one.`);
  if (confidence === "low") parts.push("I'm not sure about this one.");
  parts.push(
    `**Cause:** ${stopMentions(cause)}`,
    `**Fix:** ${stopMentions(fix)}`,
    `[View the failed run](https://github.com/${repository}/actions/runs/${runId})`,
    "*Written by AI, so check it before you act.*",
  );

  return parts.join("\n\n");
}

// Runs in the background, after GitHub got its reply. Throws if any step fails.
export async function handleFailedRun(github: GitHubClient, llm: LLMClient, event: WorkflowRunEvent) {
  const repository = event.repository.full_name;
  const run = event.workflow_run;
  const pullRequest = run.pull_requests[0];
  if (!pullRequest) throw new Error("No pull request found");

  const job = await github.getFailedJob(repository, run.id);
  if (!job) throw new Error("No failed job found");

  const explanation = await explainLog(llm, job.log);
  console.log(
    `webhook: ${repository} run ${run.id} PR #${pullRequest.number}: category ${explanation.category}, confidence ${explanation.confidence}`,
  );

  await github.postComment(repository, pullRequest.number, buildComment(repository, run.id, job, explanation));
}
