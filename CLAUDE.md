# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

BuildMedic is a Node.js + TypeScript backend service (Express 5), built step by step. So far it has `GET /health` and `POST /webhooks/github`. The webhook route verifies GitHub signatures and accepts failed `workflow_run` events. For each failed run it then fetches the failed jobs' logs from the GitHub API (`@octokit/rest`). Secrets are redacted from each log right after fetching. Each redacted log is then sent to OpenAI (`openai` SDK) for a short explanation of the failure, which is logged with pino (JSON logs). Logs and explanations are not stored anywhere. The developer is learning, so explain each decision simply: say what you chose, why, and one alternative if necessary.

## Working rules

- Ask before running any git command, including read-only ones like `git status`.
- Never commit. The developer reviews and commits their changes themselves.
- Only add what the current step asks for. Don't add a database, external APIs, Docker or CI unless asked.
- Explain every decision simply
- Every new route gets a Vitest + Supertest test
- Run npm run lint and npm test before saying a task is done
- Don't install new packages without asking

## Commands

Requires Node >= 24.

- `npm run dev`: run `src/server.ts` with tsx in watch mode (no build step). Port comes from `PORT`, default 3000.
- `npm run build`: `tsc -p tsconfig.build.json`, which compiles `src/` only into `dist/`.
- `npm start`: run the compiled `dist/server.js`.
- `dev` and `start` load `.env` with Node's built-in `--env-file-if-exists` (no dotenv). Copy `.env.example` to `.env`. `GITHUB_WEBHOOK_SECRET`, `GITHUB_TOKEN` and `OPENAI_API_KEY` are required, and the server exits at startup if any is missing. `OPENAI_MODEL` defaults to `gpt-4o-mini` (set but blank is an error). The token is a fine-grained PAT with Actions: Read-only.
- `npm test`: `vitest run`, which runs once and exits.
  - Single file: `npx vitest run tests/health.test.ts`
  - Single test by name: `npx vitest run -t "returns 200"`
  - Watch mode: `npx vitest`
- `npm run lint`: `eslint .`
- `npm run format`: `prettier --write .`. To check without writing, run `npx prettier --check .`.
- Type-check everything, including tests: `npx tsc -p tsconfig.json`. `npm run build` checks only `src/`.

## Architecture and conventions

- **App vs server split.** `src/app.ts` exports `createApp(config, deps)`. It never calls `listen()`, reads `process.env`, or creates network clients. `src/server.ts` is the only entry point:
  - it calls `loadConfig(process.env)` from `src/config.ts`. That function parses the env with a Zod schema (`envSchema`), which also renames the vars to camelCase, and throws on missing or blank required variables;
  - it builds the real dependencies: `new Octokit({ auth: config.githubToken })` → `createGithubClient`. This is the only place the token is used;
  - it creates the `pino()` logger first, so even config errors are logged through it;
  - it builds `createOpenaiClient(config)` from `src/openai/client.ts`, the only place the OpenAI key is used, and wraps it once as `explain = (log) => explainFailure(openai, config.openaiModel, log)`. The app never sees the OpenAI SDK, only this function;
  - then `createApp(config, { github, explain, logger })`. These deps are the `WebhookDeps` interface in `src/webhooks/github.ts`, passed down unchanged to the handler and `processFailedWorkflowRun`;
  - then `listen()`.

  New env vars are added to `envSchema`; `AppConfig` is inferred from it. New external services go into `createApp`'s `deps` parameter as small interfaces.

- **Testing with fakes (dependency injection, no `vi.mock`).**
  - Tests call `createApp(testConfig, { github: { fetchFailedJobLogs: vi.fn() }, explain: vi.fn(), logger })`, where `logger` is `{ info: vi.fn(), error: vi.fn() }` cast `as unknown as Logger`. They drive it with supertest, so no real port is opened and no env vars are touched. Tests and CI never need a real API key.
  - `src/github/client.ts` takes its Octokit as an argument. Its tests pass a fake object (`paginate` and `rest.actions.*` as `vi.fn()`, cast `as unknown as Octokit`).
  - Tests never call the real GitHub or OpenAI.

- **Middleware order in `createApp`.** `app.post("/webhooks/github", express.raw(...), createGithubWebhookHandler(...))` is registered _before_ `app.use(express.json())`. The route needs its own `express.raw()` because the HMAC signature must be computed over the exact raw bytes, and a body can only be read once. Any other route that needs raw bytes must also go before `express.json()`.
- **Webhook flow** (`src/webhooks/github.ts`):
  - Read the raw body.
  - Verify `X-Hub-Signature-256`: compare lengths, then `timingSafeEqual`. Missing or invalid signature → 401.
  - Only then `JSON.parse` (bad JSON → 400).
  - Check the payload with `failedWorkflowRunSchema.safeParse` (Zod). A match means: action `completed`, conclusion `failure`, plus the run id and the repository owner and name. A match with `X-GitHub-Event: workflow_run` → reply 202 _first_, then `void processFailedWorkflowRun(deps, run)`. Anything else → 204.
  - `processFailedWorkflowRun`: fetch failed job logs → `redactSecrets` → for each job, one at a time, `await explain(log)` → `logger.info({ runId, jobName, explanation })`, where `explanation` is the `{ cause, fix, confidence }` object. Any error (GitHub or OpenAI) is caught and logged with `logger.error({ runId, error: message })`; the remaining jobs of that run are skipped.
- **Secret redaction** (`src/redact.ts`):
  - `processFailedWorkflowRun` runs `redactSecrets` on every job log immediately after `fetchFailedJobLogs`, so no other code ever sees an unredacted log. Keep it that way for any new use of logs.
  - Rules are `{ name, pattern }` pairs applied in order, and each match becomes `[REDACTED:<name>]`. Rules that keep a label or prefix use a regex lookbehind `(?<=…)`, so every rule uses the same `replace` call.
  - Order matters:
    - `private_key` (multi-line) runs first;
    - `secret_value` (the password/secret/token/api_key labels) runs before the shape rules, so it never re-redacts an existing `[REDACTED:…]` marker.
  - Tests build fake secrets in code (e.g. `"ghp_" + "a".repeat(36)`), so secret scanners don't flag the repo.
- **LLM explanation** (`src/openai/explain.ts`):
  - The client is built with `maxRetries: 2` and `timeout: 30_000`.
  - `explainFailure(openai, model, log)` sends a fixed system prompt plus the last 200 lines of the log (`getLogTail`) to `chat.completions.parse` with `response_format: zodResponseFormat(explanationSchema, "explanation")` (structured outputs, `openai/helpers/zod`). It returns the parsed `Explanation` object: `{ cause, fix, confidence: "low" | "medium" | "high" }`.
  - It throws if the model refuses (`message.refusal`) or `message.parsed` is missing. It doesn't catch any errors, so its caller must (today: `processFailedWorkflowRun`'s `try/catch`, via the injected `explain`). Only pass it logs that went through `redactSecrets`.
  - Tests fake `chat.completions.parse` with `vi.fn()` resolving `{ choices: [{ message: { parsed, refusal } }] }` (cast `as unknown as OpenAI`).
- **Background work must never reject.** An unhandled rejection crashes the Node process. Fire-and-forget functions like `processFailedWorkflowRun` wrap their whole body in `try/catch` and log errors, and are called with `void` to satisfy `@typescript-eslint/no-floating-promises`. Keep both parts of this pattern for any new background work.
- **Fetching logs** (`fetchFailedJobLogs`):
  - `octokit.paginate` lists all jobs of the run (latest attempt only) and keeps those with `conclusion === "failure"`.
  - Each failed job's log is downloaded one at a time. Octokit follows GitHub's redirect. The response arrives as a string, or as an `ArrayBuffer` for a binary content type, which is then decoded to text.
  - Any API error rejects the whole call, and the caller catches it.
- **ESM throughout** (`"type": "module"`, `module: NodeNext`). Relative imports must use the `.js` extension even from `.ts` files, e.g. `import { createApp } from "./app.js"`. `verbatimModuleSyntax` is on, so type-only imports need `import type`.
- **Two tsconfigs.**
  - `tsconfig.json` covers `src` and `tests` with `noEmit`. The editor and ESLint use it.
  - `tsconfig.build.json` extends it and emits only `src` into `dist/`.
  - TypeScript 6 doesn't load `@types` packages automatically. `types: ["node"]` is set explicitly, so a new global type package must be added to that list.
- **Tests** live in `tests/`, outside `src/`, so they never end up in `dist/`.
- **ESLint** uses the flat config (`eslint.config.js`) with typescript-eslint `recommendedTypeChecked`, which needs type information. Its `projectService` resolves files through `tsconfig.json`. A new lint-able file outside `src/` and `tests/`, such as a root-level `.js` or `.ts` config, must either be added to `tsconfig.json` `include` or to `allowDefaultProject`. `eslint-config-prettier` must stay the last entry so that Prettier alone owns formatting. Don't add `eslint-plugin-prettier`.

## Code style

- Keep code simple: plain functions, clear names, early returns. Code should be easy to understand on first read.
- Prefer a well-known library over hand-written code when it makes the code shorter and clearer (e.g. Zod for env variables and webhook payloads).
- No clever TypeScript: avoid complex generics and type tricks. `as unknown as` only in tests.
- Don't create helpers, layers, or files that are used only once.
- Comments: one short comment above each function saying what it does. No inline comments.
- Always try to keep the code simple
