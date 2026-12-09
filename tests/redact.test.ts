import { describe, expect, it } from "vitest";
import { redactSecrets } from "../src/redact.js";

const fakeGithubTokens = [
  "ghp_" + "a".repeat(36),
  "gho_" + "b".repeat(36),
  "ghs_" + "c".repeat(36),
  "github_pat_" + "d".repeat(22) + "_" + "e".repeat(59),
];
const fakeAwsKey = "AKIAIOSFODNN7EXAMPLE";
const fakeOpenAiKey = "sk-proj-" + "f".repeat(40);
const privateKeyBlock = [
  "-----BEGIN " + "RSA PRIVATE KEY-----",
  "MIIEowIBAAKCAQEAfakefakefakefake",
  "c29tZSBmYWtlIGtleSBkYXRh",
  "-----END " + "RSA PRIVATE KEY-----",
].join("\n");

describe("redactSecrets", () => {
  it("redacts GitHub tokens", () => {
    for (const token of fakeGithubTokens) {
      expect(redactSecrets(`using ${token} to push`)).toBe("using [REDACTED:github_token] to push");
    }
  });

  it("redacts AWS access keys", () => {
    expect(redactSecrets(`key ${fakeAwsKey} loaded`)).toBe("key [REDACTED:aws_access_key] loaded");
  });

  it("redacts OpenAI keys", () => {
    expect(redactSecrets(`OPENAI ${fakeOpenAiKey}`)).toBe("OPENAI [REDACTED:openai_key]");
  });

  it("redacts bearer tokens but keeps the header name", () => {
    expect(redactSecrets("Authorization: Bearer abc.def-123_xyz")).toBe(
      "Authorization: Bearer [REDACTED:bearer_token]",
    );
  });

  it("redacts only the password inside a URL", () => {
    expect(redactSecrets("connecting to postgres://admin:hunter2@db:5432/app")).toBe(
      "connecting to postgres://admin:[REDACTED:url_password]@db:5432/app",
    );
  });

  it("redacts a multi-line private key block and keeps the lines around it", () => {
    const log = `before\n${privateKeyBlock}\nafter`;

    expect(redactSecrets(log)).toBe("before\n[REDACTED:private_key]\nafter");
  });

  it("redacts values after password, secret, token and api key labels but keeps the labels", () => {
    const log = [
      "password=hunter2",
      "DB_SECRET: s3cr3t",
      'API_KEY: "abc123"',
      '{"token": "xyz789"}',
      "apikey=qwerty&page=2",
    ].join("\n");

    expect(redactSecrets(log)).toBe(
      [
        "password=[REDACTED:secret_value]",
        "DB_SECRET: [REDACTED:secret_value]",
        'API_KEY: "[REDACTED:secret_value]"',
        '{"token": "[REDACTED:secret_value]"}',
        "apikey=[REDACTED:secret_value]&page=2",
      ].join("\n"),
    );
  });
  it("redacts Slack tokens", () => {
    expect(redactSecrets("Slack token is xoxb-123-abc")).toBe(
      "Slack token is [REDACTED:slack-token]",
    );
  });

  it("leaves a normal log line unchanged", () => {
    const line = "Error: expected 200, got 401";

    expect(redactSecrets(line)).toBe(line);
  });

  it("leaves a 40-character commit SHA unchanged", () => {
    const line = "HEAD is now at 3f786850e387550fdab836ed7e6dc881de23001b";

    expect(redactSecrets(line)).toBe(line);
  });

  it("redacts two different secrets in the same text", () => {
    const log = `aws ${fakeAwsKey} and github ${fakeGithubTokens[0]}`;

    expect(redactSecrets(log)).toBe(
      "aws [REDACTED:aws_access_key] and github [REDACTED:github_token]",
    );
  });
});
