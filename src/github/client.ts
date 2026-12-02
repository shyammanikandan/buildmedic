import type { Octokit } from "@octokit/rest";

export interface FailedJobLog {
  jobId: number;
  jobName: string;
  log: string;
}

export interface GithubClient {
  fetchFailedJobLogs(owner: string, repo: string, runId: number): Promise<FailedJobLog[]>;
}

// Wraps an Octokit instance (passed in, so tests can use a fake) with the GitHub calls we need.
export function createGithubClient(octokit: Octokit): GithubClient {
  return {
    async fetchFailedJobLogs(owner, repo, runId) {
      const jobs = await octokit.paginate(octokit.rest.actions.listJobsForWorkflowRun, {
        owner,
        repo,
        run_id: runId,
        per_page: 100,
      });

      const results: FailedJobLog[] = [];
      for (const job of jobs.filter((job) => job.conclusion === "failure")) {
        const { data } = await octokit.rest.actions.downloadJobLogsForWorkflowRun({
          owner,
          repo,
          job_id: job.id,
        });
        const log = data instanceof ArrayBuffer ? new TextDecoder().decode(data) : String(data);
        results.push({ jobId: job.id, jobName: job.name, log });
      }

      return results;
    },
  };
}
