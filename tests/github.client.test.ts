// Tests fetchFailedJobLogs with a FAKE Octokit. No network, never the real GitHub.
import type { Octokit } from "@octokit/rest";
import { describe, expect, it, vi } from "vitest";
import { createGithubClient } from "../src/github/client.js";

// Builds a fake with only the 3 members our code uses.
// vi.fn() is a pretend function: it returns what we say and remembers its calls.
function fakeOctokit(jobs: { id: number; name: string; conclusion: string | null }[]) {
  const downloadJobLogsForWorkflowRun = vi.fn(({ job_id }: { job_id: number }) =>
    Promise.resolve({ data: `log for job ${job_id}` }),
  );
  const octokit = {
    paginate: vi.fn().mockResolvedValue(jobs), // pretends to be "all pages of jobs"
    rest: {
      actions: {
        listJobsForWorkflowRun: vi.fn(), // only handed to paginate, never called directly
        downloadJobLogsForWorkflowRun,
      },
    },
  } as unknown as Octokit; // "trust me, TypeScript: this fake is good enough"

  return { octokit, downloadJobLogsForWorkflowRun };
}

describe("fetchFailedJobLogs", () => {
  it("returns only the failed job's log when a run has 1 failed + 1 successful job", async () => {
    const { octokit, downloadJobLogsForWorkflowRun } = fakeOctokit([
      { id: 1, name: "test", conclusion: "failure" },
      { id: 2, name: "lint", conclusion: "success" },
    ]);

    const result = await createGithubClient(octokit).fetchFailedJobLogs("octo", "repo", 42);

    expect(result).toEqual([{ jobId: 1, jobName: "test", log: "log for job 1" }]);
    expect(downloadJobLogsForWorkflowRun).toHaveBeenCalledTimes(1);
    expect(downloadJobLogsForWorkflowRun).toHaveBeenCalledWith({
      owner: "octo",
      repo: "repo",
      job_id: 1,
    });
  });

  it("returns an empty array when no jobs failed", async () => {
    const { octokit, downloadJobLogsForWorkflowRun } = fakeOctokit([
      { id: 1, name: "test", conclusion: "success" },
      { id: 2, name: "lint", conclusion: "skipped" },
    ]);

    const result = await createGithubClient(octokit).fetchFailedJobLogs("octo", "repo", 42);

    expect(result).toEqual([]);
    expect(downloadJobLogsForWorkflowRun).not.toHaveBeenCalled();
  });
});
