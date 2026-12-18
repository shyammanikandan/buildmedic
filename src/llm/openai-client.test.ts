import { describe, expect, it } from "vitest";
import { createOpenAIClient } from "./openai-client.js";

describe("createOpenAIClient", () => {
  it("exposes the configured model", () => {
    const client = createOpenAIClient({ apiKey: "sk-test-not-real", model: "test-model", timeoutMs: 5000 });

    expect(client.model).toBe("test-model");
  });
});
