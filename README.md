# BuildMedic

BuildMedic explains failed CI builds. You send it the log of a failed job, and an LLM answers with the likely cause and a fix.

Planned: an evaluation script, GitHub webhooks, fetching logs with secret redaction, and PR comments.

## Run locally

Requires Node.js 22 or newer.

```sh
npm install
npm test                # no env vars or network needed: tests use a fake LLM
cp .env.example .env    # then fill in OPENAI_API_KEY, OPENAI_MODEL, BUILDMEDIC_API_KEY
npm run dev             # http://localhost:3000
```

The server refuses to start if a required variable is missing. Never commit `.env`.

## Explain a failed CI log

`POST /explain` needs the `x-api-key` header to match `BUILDMEDIC_API_KEY`. Long logs are trimmed, keeping the end.

```sh
curl -s http://localhost:3000/explain \
  -H "Content-Type: application/json" \
  -H "x-api-key: $BUILDMEDIC_API_KEY" \
  -d '{"log": "npm ERR! Test failed.\nFAIL src/app.test.ts\n  Expected 200, received 500"}'
```

```json
{
  "category": "test_failure",
  "cause": "The test in src/app.test.ts expected status 200 but received 500.",
  "fix": "Check why the route returns 500 and fix the error, then run the test again.",
  "confidence": "medium"
}
```

| Status | Meaning |
| --- | --- |
| `400` | Missing or empty `log`, or invalid JSON |
| `401` | Missing or wrong `x-api-key` |
| `413` | Body larger than 200 KB |
| `502` | The LLM call failed or its answer was invalid, twice |

## Docker

```sh
docker build -t buildmedic:dev .
docker run --rm --env-file .env -p 3000:3000 buildmedic:dev
curl http://localhost:3000/health
```

Design decisions: [docs/decisions/](docs/decisions/). AWS setup: [infra/aws/README.md](infra/aws/README.md).
