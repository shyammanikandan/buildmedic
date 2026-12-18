import { describe, expect, it } from "vitest";
import { CHARS_PER_TOKEN, fitLogToBudget } from "./budget.js";

describe("fitLogToBudget", () => {
  it("returns the log unchanged when it fits", () => {
    const log = "a".repeat(10 * CHARS_PER_TOKEN);
    expect(fitLogToBudget(log, 10)).toBe(log);
  });

  it("keeps the end of the log and marks how much was truncated", () => {
    const firstLine = "FIRST LINE\n";
    const middle = "m".repeat(50);
    const end = "x".repeat(41) + "ERROR: build failed";
    const log = firstLine + middle + end;
    const maxTokens = 20;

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
