import type OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { describe, expect, it, vi } from "vitest";
import { explainFailure, explanationSchema, getLogTail } from "../src/openai/explain.js";

// Builds a fake OpenAI client whose chat.completions.parse resolves with the given message.
function fakeOpenai(message: { parsed: unknown; refusal: string | null }) {
  const parse = vi.fn().mockResolvedValue({ choices: [{ message }] });
  return { openai: { chat: { completions: { parse } } } as unknown as OpenAI, parse };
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
  it("sends the model, prompt, last 200 log lines and schema, and returns the parsed explanation", async () => {
    const explanation = { cause: "A test failed.", fix: "Fix the test.", confidence: "high" };
    const { openai, parse } = fakeOpenai({ parsed: explanation, refusal: null });
    const lines = Array.from({ length: 250 }, (_, i) => `line ${i + 1}`);

    const result = await explainFailure(openai, "test-model", lines.join("\n"));

    expect(result).toEqual(explanation);
    expect(parse).toHaveBeenCalledWith({
      model: "test-model",
      messages: [
        {
          role: "system",
          content:
            "You are a CI expert. Read this GitHub Actions log. Explain why the build failed, how to fix it, and how confident you are (low, medium or high).",
        },
        { role: "user", content: lines.slice(50).join("\n") },
      ],
      response_format: zodResponseFormat(explanationSchema, "explanation"),
    });
  });

  it("throws with the refusal text when the model refuses", async () => {
    const { openai } = fakeOpenai({ parsed: null, refusal: "I can't help with that." });

    await expect(explainFailure(openai, "test-model", "some log")).rejects.toThrow(
      "I can't help with that.",
    );
  });

  it("throws when the parsed result is missing", async () => {
    const { openai } = fakeOpenai({ parsed: null, refusal: null });

    await expect(explainFailure(openai, "test-model", "some log")).rejects.toThrow(
      "Model returned no parsed explanation",
    );
  });
});
