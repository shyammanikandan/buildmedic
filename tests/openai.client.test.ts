import OpenAI from "openai";
import { describe, expect, it } from "vitest";
import { createOpenaiClient } from "../src/openai/client.js";

describe("createOpenaiClient", () => {
  it("builds an OpenAI client with the API key from config, 2 retries and a 30s timeout", () => {
    const client = createOpenaiClient({
      port: 0,
      githubWebhookSecret: "test-secret",
      githubToken: "test-token",
      openaiApiKey: "test-key",
      openaiModel: "test-model",
    });

    expect(client).toBeInstanceOf(OpenAI);
    expect(client.apiKey).toBe("test-key");
    expect(client.maxRetries).toBe(2);
    expect(client.timeout).toBe(30000);
  });
});
