import { describe, expect, it, vi } from "vitest";
import { MAX_LOG_CHARS, SYSTEM_PROMPT, explainLog } from "./explain.js";

const EXPLANATION = {
  category: "test_failure",
  cause: "A test failed.",
  fix: "Update the expected value.",
  confidence: "high",
};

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
});
