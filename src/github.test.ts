import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

// A fake GitHub client that always finds one failed job.
function fakeGitHub() {
  return {
    getFailedJob: vi.fn(async () => ({ name: "checks", log: "npm ERR! Test failed.", failedJobs: 1 })),
    postComment: vi.fn(async () => {}),
  };
}

// A fake LLM that always answers with this explanation as JSON.
function fakeLlm(explanation: object) {
  return { complete: vi.fn(async () => JSON.stringify(explanation)) };
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("handleFailedRun", () => {
  it("explains the log of the failed job", async () => {
    const github = fakeGitHub();
    const llm = fakeLlm(EXPLANATION);

    await handleFailedRun(github, llm, EVENT);

    expect(github.getFailedJob).toHaveBeenCalledWith("example-org/orders-api", 123);
    expect(llm.complete).toHaveBeenCalledWith(expect.any(String), "<log>\nnpm ERR! Test failed.\n</log>");
  });

  it("throws when no failed job is found", async () => {
    const github = { ...fakeGitHub(), getFailedJob: vi.fn(async () => undefined) };

    await expect(handleFailedRun(github, fakeLlm(EXPLANATION), EVENT)).rejects.toThrow("No failed job found");
  });

  it("posts the cause and fix on the pull request", async () => {
    const github = fakeGitHub();

    await handleFailedRun(github, fakeLlm(EXPLANATION), EVENT);

    expect(github.postComment).toHaveBeenCalledWith(
      "example-org/orders-api",
      7,
      expect.stringContaining("**Cause:** A test failed.\n\n**Fix:** Update the expected value."),
    );
  });

  it("says it isn't sure when confidence is low", async () => {
    const github = fakeGitHub();

    await handleFailedRun(github, fakeLlm({ ...EXPLANATION, confidence: "low" }), EVENT);

    expect(github.postComment).toHaveBeenCalledWith(
      "example-org/orders-api",
      7,
      expect.stringContaining("I'm not sure about this one."),
    );
  });

  it("stops @ mentions from notifying people", async () => {
    const github = fakeGitHub();

    await handleFailedRun(github, fakeLlm({ ...EXPLANATION, cause: "Ask @someone." }), EVENT);

    expect(github.postComment).toHaveBeenCalledWith(
      "example-org/orders-api",
      7,
      expect.stringContaining("Ask @\u200bsomeone."),
    );
  });
});
