import type OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";
import { explainFailure, getLogTail } from "../src/openai/explain.js";

// Builds a fake OpenAI client whose chat.completions.create resolves with the given content.
function fakeOpenai(content: string | null) {
  const create = vi.fn().mockResolvedValue({ choices: [{ message: { content } }] });
  return { openai: { chat: { completions: { create } } } as unknown as OpenAI, create };
}

describe("getLogTail", () => {
  it("returns only the last maxLines lines of a longer log", () => {
    expect(getLogTail("a\nb\nc\nd\ne", 2)).toBe("d\ne");
  });

  it("returns a shorter log unchanged", () => {
    expect(getLogTail("a\nb", 5)).toBe("a\nb");
  });

  it("returns an empty string for an empty log", () => {
    expect(getLogTail("", 5)).toBe("");
  });
});

describe("explainFailure", () => {
  it("sends the model, system prompt and last 200 log lines, and returns the content", async () => {
    const { openai, create } = fakeOpenai("The test failed because X. Fix Y.");
    const lines = Array.from({ length: 250 }, (_, i) => `line ${i + 1}`);

    const result = await explainFailure(openai, "test-model", lines.join("\n"));

    expect(result).toBe("The test failed because X. Fix Y.");
    expect(create).toHaveBeenCalledWith({
      model: "test-model",
      messages: [
        {
          role: "system",
          content:
            "You are a CI expert. Read this GitHub Actions log. Explain in 2-3 sentences why the build failed and how to fix it.",
        },
        { role: "user", content: lines.slice(50).join("\n") },
      ],
    });
  });

  it("returns an empty string when the content is null", async () => {
    const { openai } = fakeOpenai(null);

    expect(await explainFailure(openai, "test-model", "some log")).toBe("");
  });
});
