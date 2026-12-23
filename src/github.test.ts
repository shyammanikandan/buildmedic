import { afterEach, describe, expect, it, vi } from "vitest";
import { handleFailedRun } from "./github.js";

const EVENT = {
  action: "completed",
  repository: { full_name: "example-org/orders-api" },
  workflow_run: { id: 123, conclusion: "failure", pull_requests: [{ number: 7 }] },
};
const EXPLANATION = {
  category: "test_failure",
  cause: "A test failed.",
  fix: "Update the expected value.",
  confidence: "high",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("handleFailedRun", () => {
  it("explains the log of the failed job", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const github = { getFailedJob: vi.fn(async () => ({ name: "checks", log: "npm ERR! Test failed.", failedJobs: 1 })) };
    const llm = { complete: vi.fn(async () => JSON.stringify(EXPLANATION)) };

    await handleFailedRun(github, llm, EVENT);

    expect(github.getFailedJob).toHaveBeenCalledWith("example-org/orders-api", 123);
    expect(llm.complete).toHaveBeenCalledWith(expect.any(String), "<log>\nnpm ERR! Test failed.\n</log>");
  });

  it("throws when no failed job is found", async () => {
    const github = { getFailedJob: vi.fn(async () => undefined) };
    const llm = { complete: vi.fn(async () => JSON.stringify(EXPLANATION)) };

    await expect(handleFailedRun(github, llm, EVENT)).rejects.toThrow("No failed job found");
  });
});
