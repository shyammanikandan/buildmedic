import { describe, expect, it } from "vitest";
import { createOpenAIClient, DEFAULT_OPENAI_TIMEOUT_MS, readOpenAIConfig } from "./openai-client.js";

// Only configuration is tested here: no request is ever sent to OpenAI.
const VALID_ENV = { OPENAI_API_KEY: "sk-test-not-real", OPENAI_MODEL: "test-model" };

describe("readOpenAIConfig", () => {
  it("reads the settings and defaults the timeout to 20000 ms", () => {
    expect(readOpenAIConfig(VALID_ENV)).toEqual({
      apiKey: "sk-test-not-real",
      model: "test-model",
      timeoutMs: DEFAULT_OPENAI_TIMEOUT_MS,
    });
    expect(DEFAULT_OPENAI_TIMEOUT_MS).toBe(20_000);
  });

  it("parses OPENAI_TIMEOUT_MS", () => {
    expect(readOpenAIConfig({ ...VALID_ENV, OPENAI_TIMEOUT_MS: "5000" }).timeoutMs).toBe(5000);
  });

  it("names a missing variable", () => {
    expect(() => readOpenAIConfig({ OPENAI_API_KEY: "sk-test-not-real" })).toThrow(/OPENAI_MODEL is required/);
  });

  it("treats an empty value as missing", () => {
    expect(() => readOpenAIConfig({ ...VALID_ENV, OPENAI_API_KEY: "" })).toThrow(/OPENAI_API_KEY is required/);
  });

  it("names an invalid timeout without echoing secret values", () => {
    const call = () => readOpenAIConfig({ ...VALID_ENV, OPENAI_TIMEOUT_MS: "soon" });
    expect(call).toThrow(/OPENAI_TIMEOUT_MS must be a positive integer/);
    expect(call).not.toThrow(/sk-test-not-real/);
  });
});

describe("createOpenAIClient", () => {
  it("exposes the configured model", () => {
    expect(createOpenAIClient(VALID_ENV).model).toBe("test-model");
  });

  it("fails fast on invalid configuration", () => {
    expect(() => createOpenAIClient({})).toThrow(/Invalid configuration/);
  });
});
