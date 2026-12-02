// Small wrapper around the GitHub API (Octokit). The Octokit instance is passed IN,
// so tests can hand us a fake one and never call the real GitHub.
import type { Octokit } from "@octokit/rest";

export interface FailedJobLog {
  jobId: number;
  jobName: string;
  log: string;
}

export interface GithubClient {
  fetchFailedJobLogs(owner: string, repo: string, runId: number): Promise<FailedJobLog[]>;
}

// The log download's response type isn't declared, so convert whatever arrives into text.
function toText(data: unknown): string {
  if (typeof data === "string") return data;
  if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
  return String(data);
}

export function createGithubClient(octokit: Octokit): GithubClient {
  return {
    async fetchFailedJobLogs(owner, repo, runId) {
      // a) List the run's jobs. paginate() follows every page of results.
      //    By default GitHub returns only the latest attempt's jobs.
      const jobs = await octokit.paginate(octokit.rest.actions.listJobsForWorkflowRun, {
        owner,
        repo,
        run_id: runId,
        per_page: 100,
      });

      // b) Keep only the failed ones.
      const failedJobs = jobs.filter((job) => job.conclusion === "failure");

      // c) Download each failed job's log, one at a time.
      //    GitHub replies with a redirect to a temporary URL; Octokit follows it for us.
      const results: FailedJobLog[] = [];
      for (const job of failedJobs) {
        const response = await octokit.rest.actions.downloadJobLogsForWorkflowRun({
          owner,
          repo,
          job_id: job.id,
        });
        results.push({ jobId: job.id, jobName: job.name, log: toText(response.data) });
      }

      // d) [{ jobId, jobName, log }]
      return results;
    },
  };
}
