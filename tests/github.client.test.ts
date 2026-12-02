import type { Octokit } from "@octokit/rest";
import { describe, expect, it, vi } from "vitest";
import { createGithubClient } from "../src/github/client.js";

// Builds a fake Octokit with only the 3 members our code uses, so tests never call GitHub.
function fakeOctokit(jobs: { id: number; name: string; conclusion: string | null }[]) {
  const downloadJobLogsForWorkflowRun = vi.fn(({ job_id }: { job_id: number }) =>
    Promise.resolve({ data: `log for job ${job_id}` }),
  );
  const octokit = {
    paginate: vi.fn().mockResolvedValue(jobs),
    rest: {
      actions: {
        listJobsForWorkflowRun: vi.fn(),
        downloadJobLogsForWorkflowRun,
      },
    },
  } as unknown as Octokit;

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
