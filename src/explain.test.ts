import { describe, expect, it, vi } from "vitest";
import { MAX_LOG_CHARS, SYSTEM_PROMPT, explainLog, redactSecrets } from "./explain.js";

const EXPLANATION = {
  category: "test_failure",
  cause: "A test failed.",
  fix: "Update the expected value.",
  confidence: "high",
};

// Joined from parts, so secret scanning doesn't mistake it for a real token.
const FAKE_TOKEN = "ghp" + "_" + "a".repeat(36);

describe("redactSecrets", () => {
  it("redacts a GitHub token, a password in a URL and a password=value", () => {
    const log = [
      `Using ${FAKE_TOKEN} to log in`,
      "Connecting to postgres://app:" + "hunter2" + "@localhost:5432/test",
      "DB_PASSWORD=" + "hunter2" + " npm test",
    ].join("\n");

    expect(redactSecrets(log)).toBe(
      [
        "Using [REDACTED] to log in",
        "Connecting to postgres://app:[REDACTED]@localhost:5432/test",
        "DB_PASSWORD=[REDACTED] npm test",
      ].join("\n"),
    );
  });

  it("leaves a normal log unchanged", () => {
    const log = "npm ERR! Test failed.\nFAIL src/app.test.ts:12:5\nError: connect ECONNREFUSED 127.0.0.1:4000";

    expect(redactSecrets(log)).toBe(log);
  });
});

describe("explainLog", () => {
  it("sends the log inside <log> tags", async () => {
    const llm = { complete: vi.fn(async () => JSON.stringify(EXPLANATION)) };

    await explainLog(llm, "npm ERR! Test failed.");

    expect(llm.complete).toHaveBeenCalledWith(SYSTEM_PROMPT, "<log>\nnpm ERR! Test failed.\n</log>");
  });

  it("keeps the end of a long log", async () => {
    const llm = { complete: vi.fn(async () => JSON.stringify(EXPLANATION)) };
    const log = "START " + "x".repeat(MAX_LOG_CHARS) + " FINAL ERROR";

    await explainLog(llm, log);

    expect(llm.complete).toHaveBeenCalledWith(SYSTEM_PROMPT, expect.stringContaining("FINAL ERROR"));
    expect(llm.complete).not.toHaveBeenCalledWith(SYSTEM_PROMPT, expect.stringContaining("START"));
  });

  it("tries once more when the first answer is invalid", async () => {
    const llm = {
      complete: vi.fn().mockResolvedValueOnce("not JSON").mockResolvedValueOnce(JSON.stringify(EXPLANATION)),
    };

    const result = await explainLog(llm, "npm ERR! Test failed.");

    expect(result).toEqual(EXPLANATION);
    expect(llm.complete).toHaveBeenCalledTimes(2);
  });

  it("sends the redacted log to the LLM", async () => {
    const llm = { complete: vi.fn(async () => JSON.stringify(EXPLANATION)) };

    await explainLog(llm, `Using ${FAKE_TOKEN} to log in`);

    expect(llm.complete).toHaveBeenCalledWith(SYSTEM_PROMPT, "<log>\nUsing [REDACTED] to log in\n</log>");
  });
});
