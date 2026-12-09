const rules = [
  {
    name: "private_key",
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  },
  {
    name: "secret_value",
    pattern: /(?<=(?:password|secret|token|api_?key)["']?\s*[:=]\s*["']?)[^\s"',;&]+/gi,
  },
  {
    name: "github_token",
    pattern: /\b(?:gh[pos]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
  },
  {
    name: "aws_access_key",
    pattern: /\bAKIA[0-9A-Z]{16}\b/g,
  },
  {
    name: "openai_key",
    pattern: /\bsk-[A-Za-z0-9_-]{20,}/g,
  },
  {
    name: "bearer_token",
    pattern: /(?<=\bBearer\s+)[A-Za-z0-9._~+/-]+=*/g,
  },
  {
    name: "url_password",
    pattern: /(?<=[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:)[^\s@/]+(?=@)/gi,
  },
  { name: "slack-token", pattern: /xox[bp]-[A-Za-z0-9-]+/g },
];

// Replaces every secret found in the text with [REDACTED:<rule name>].
export function redactSecrets(text: string): string {
  let result = text;
  for (const rule of rules) {
    result = result.replace(rule.pattern, `[REDACTED:${rule.name}]`);
  }
  return result;
}
