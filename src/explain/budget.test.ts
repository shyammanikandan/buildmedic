import { describe, expect, it } from "vitest";
import { CHARS_PER_TOKEN, estimateTokens, fitLogToBudget } from "./budget.js";

describe("estimateTokens", () => {
  it("estimates ~4 characters per token, rounding up", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcde")).toBe(2);
  });
});

describe("fitLogToBudget", () => {
  it("returns the log unchanged when it fits", () => {
    const log = "a".repeat(10 * CHARS_PER_TOKEN);
    expect(fitLogToBudget(log, 10)).toBe(log);
  });

  it("keeps the end of the log and marks how much was truncated", () => {
    const firstLine = "FIRST LINE\n"; // 11 chars
    const middle = "m".repeat(50); // 50 chars
    const end = "x".repeat(41) + "ERROR: build failed"; // 60 chars
    const log = firstLine + middle + end; // 121 chars
    const maxTokens = 20; // 80 chars

    const result = fitLogToBudget(log, maxTokens);

    expect(result).toBe(`[...truncated 41 chars]\n${log.slice(-80)}`);
    expect(result.endsWith("ERROR: build failed")).toBe(true);
    expect(result).not.toContain("FIRST LINE");
  });

  it("throws when the budget is 0 or negative", () => {
    expect(() => fitLogToBudget("log", 0)).toThrow(/greater than 0/);
    expect(() => fitLogToBudget("log", -5)).toThrow(/greater than 0/);
  });
});
