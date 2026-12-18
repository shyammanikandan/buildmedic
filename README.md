# BuildMedic

BuildMedic explains failed CI builds. When a GitHub Actions job fails, it fetches and trims the logs, redacts secrets, looks up relevant runbooks and past failures, and asks an LLM for the likely cause and fix. The result is posted as a comment on the pull request, with a confidence level and sources.

**Status:** early development

## Run locally

Requires Node.js 22 or newer.

```sh
npm install
npm test        # no environment variables or network needed: tests use a fake LLM client
```

To run the server, it needs a few environment variables, and it refuses to start without them. If any are missing or invalid, it lists all of them by name. They're listed in [.env.example](.env.example). Copy it to `.env` (never commit `.env`) and fill in the values. `npm run dev` loads `.env` automatically and fails if the file doesn't exist:

```sh
cp .env.example .env    # then fill in OPENAI_API_KEY, OPENAI_MODEL, BUILDMEDIC_API_KEY
npm run dev             # http://localhost:3000
```

### Explain a failed CI log

`POST /explain` sends a CI log to the LLM and returns a short explanation with a `Fix:` line. It requires the `x-api-key` header to match `BUILDMEDIC_API_KEY`. The log must be non-empty and at most 200 KB.

```sh
curl -s http://localhost:3000/explain \
  -H "Content-Type: application/json" \
  -H "x-api-key: $BUILDMEDIC_API_KEY" \
  -d '{"log": "npm ERR! Test failed.\nFAIL src/app.test.ts\n  Expected 200, received 500"}'
```

Response:

```json
{
  "explanation": "The test suite failed because ... \nFix: ...",
  "usage": { "inputTokens": 412, "outputTokens": 96 },
  "model": "gpt-4.1-mini",
  "promptVersion": "v1"
}
```

| Status | Meaning |
| --- | --- |
| `401` | Missing or wrong `x-api-key` |
| `400` | Invalid body (missing or empty `log`, or invalid JSON) |
| `413` | Body larger than 200 KB |
| `502` | The LLM call failed. Details are deliberately not returned. |

Long logs are trimmed to about 8,000 tokens, keeping the end. See [decision 0008](docs/decisions/0008-llm-explain-endpoint.md).

With Docker:

```sh
docker build -t buildmedic:dev .
docker run --rm --env-file .env -p 3000:3000 buildmedic:dev
curl http://localhost:3000/health
```

Design decisions are recorded in [docs/decisions/](docs/decisions/). AWS setup (ECR, GitHub OIDC role) is documented in [infra/aws/README.md](infra/aws/README.md).
