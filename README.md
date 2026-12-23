# BuildMedic

BuildMedic explains failed CI builds. When a pull request's build fails, it reads the log, asks an LLM why, and posts the likely cause and a fix as a comment.

![A BuildMedic comment](docs/comment.png)

## How it works

```mermaid
flowchart TD
  A["Pull request build fails"] -->|signed webhook| B["Check the signature, reply 202"]
  B --> C["Download the first failed job's log"]
  C --> D["Remove secrets, keep the end"]
  D --> E["LLM: category, cause, fix, confidence"]
  E --> F["Comment on the pull request"]
```

## Set up the webhook

`POST /webhooks/github` receives failed CI runs from GitHub. It downloads the log of the first failed job, redacts it and explains it. It posts the result as a new comment on the pull request.

`GITHUB_TOKEN` is a fine-grained personal access token for the repository whose builds fail. It needs two permissions: **Actions: Read-only** and **Pull requests: Read and write**.

To set up the webhook, open that repository's **Settings → Webhooks → Add webhook**:

- Payload URL: `<service URL>/webhooks/github`
- Content type: `application/json`
- Secret: the same value as `GITHUB_WEBHOOK_SECRET`
- Events: only "Workflow runs"

| Status | Meaning                                                               |
| ------ | --------------------------------------------------------------------- |
| `200`  | Ignored: not a failed pull request run, or the delivery was seen      |
| `202`  | Accepted: the run is handled in the background                        |
| `400`  | Valid signature, but an invalid payload                               |
| `401`  | Missing or wrong signature                                            |
| `413`  | Body larger than 1 MB                                                 |

- Runs on pull requests from forks are ignored, because GitHub sends them without a pull request number.
- "Redeliver" on GitHub reuses the delivery ID. A run that was handled successfully is ignored; a run whose handling failed is tried again.

## Explain a log by hand

`POST /explain` needs the `x-api-key` header to match `BUILDMEDIC_API_KEY`. Long logs are trimmed, keeping the end.

Before a log goes to the LLM, common secrets are replaced with `[REDACTED]`: GitHub tokens, AWS access key IDs, OpenAI keys, Bearer tokens, passwords in URLs, private keys, and values after names like `password` or `token`. This works by pattern, so it can miss a secret in an unusual format.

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

| Status | Meaning                                              |
| ------ | ---------------------------------------------------- |
| `400`  | Missing or empty `log`, or invalid JSON              |
| `401`  | Missing or wrong `x-api-key`                         |
| `413`  | Body larger than 200 KB                              |
| `502`  | The LLM call failed or its answer was invalid, twice |

## Evaluation

`npm run eval` sends the 10 made-up logs in [eval/logs/](eval/logs/) to the LLM and compares each category with the expected one in [eval/expected.json](eval/expected.json). Fill in every expected category first. It needs `.env` and calls the paid OpenAI API, so it doesn't run in CI.

It measures how often BuildMedic picks the right category. It doesn't check whether the cause or the fix is right. With only 10 logs it's a rough check, and the score can change a little between runs.

Score: 9 out of 10 correct (gpt-4.1-mini, 23 Dec 2026).

- The first run scored 7 out of 10. After rereading the logs, I corrected two of my own labels (03 and 07).
- Wrong: a full disk during a Docker build was labelled `build_error` instead of `other`.
- Confidence was `high` for every log, even the wrong one, so it isn't a reliable signal yet.

## Run locally

Requires Node.js 22 or newer.

```sh
npm install
npm test                # no env vars or network needed: tests use a fake LLM
cp .env.example .env    # then fill in OPENAI_API_KEY, OPENAI_MODEL, BUILDMEDIC_API_KEY, GITHUB_WEBHOOK_SECRET, GITHUB_TOKEN
npm run dev             # http://localhost:3000
```

The server refuses to start if a required variable is missing. Never commit `.env`.

## Docker

```sh
docker build -t buildmedic:dev .
docker run --rm --env-file .env -p 3000:3000 buildmedic:dev
curl http://localhost:3000/health
```

## What I'd add in production

- A queue and a database for webhook jobs, so a restart doesn't lose them.
- A GitHub App instead of a personal token, so comments come from BuildMedic and not from a person.
- Updating one comment instead of posting a new one for every failed run.
- A dedicated secret scanner, because patterns can miss secrets.
- A stronger prompt-injection guard, because a log can contain text written to mislead the LLM.
- Tracing with tokens and cost for each LLM call.
- Usage limits, so a burst of failed builds can't run up the bill.
- Infrastructure as code instead of an AWS setup made by hand.
- More evaluation logs, for a score that says more about real builds.
- Runbook search (RAG), so fixes can use a team's own documentation.

Design decisions: [docs/decisions/](docs/decisions/). AWS setup: [infra/aws/README.md](infra/aws/README.md).
