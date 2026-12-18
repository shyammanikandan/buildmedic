import { describe, expect, it } from "vitest";
import { loadServerConfig } from "./server-config.js";

const VALID_ENV = {
  BUILDMEDIC_API_KEY: "local-test-key",
  OPENAI_API_KEY: "sk-test-not-real",
  OPENAI_MODEL: "test-model",
};

describe("loadServerConfig", () => {
  it("reads all settings", () => {
    expect(loadServerConfig({ ...VALID_ENV, OPENAI_TIMEOUT_MS: "5000" })).toEqual({
      apiKey: "local-test-key",
      openAI: { apiKey: "sk-test-not-real", model: "test-model", timeoutMs: 5000 },
    });
  });

  it("defaults the OpenAI timeout to 20000 ms", () => {
    expect(loadServerConfig(VALID_ENV).openAI.timeoutMs).toBe(20_000);
  });

  it("treats an empty value as missing", () => {
    expect(() => loadServerConfig({ ...VALID_ENV, OPENAI_API_KEY: "" })).toThrow(/OPENAI_API_KEY is required/);
  });

  it("names an invalid timeout without echoing secret values", () => {
    const call = () => loadServerConfig({ ...VALID_ENV, OPENAI_TIMEOUT_MS: "soon" });

    expect(call).toThrow(/OPENAI_TIMEOUT_MS must be a positive integer/);
    expect(call).not.toThrow(/sk-test-not-real/);
  });

  it("lists every missing variable in one error", () => {
    expect(() => loadServerConfig({})).toThrow(
      "Invalid configuration: OPENAI_API_KEY is required; OPENAI_MODEL is required; BUILDMEDIC_API_KEY is required",
    );
  });

  it("lists missing and invalid variables together, once each, without their values", () => {
    const call = () =>
      loadServerConfig({ OPENAI_API_KEY: "sk-test-not-real", OPENAI_MODEL: "", OPENAI_TIMEOUT_MS: "-1.5" });

    expect(call).toThrow(
      "Invalid configuration: OPENAI_MODEL is required; OPENAI_TIMEOUT_MS must be a positive integer (milliseconds); BUILDMEDIC_API_KEY is required",
    );
    expect(call).not.toThrow(/sk-test-not-real/);
    expect(call).not.toThrow(/-1\.5/);
  });
});
