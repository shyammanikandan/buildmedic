# CLAUDE.md

## Project overview

BuildMedic receives failed-build webhooks from GitHub Actions, fetches and trims the failed job's logs, redacts secrets, retrieves relevant runbooks and past failures (RAG), and asks an LLM for a structured explanation `{ cause, fix, confidence, sources }`, which it posts as a PR comment. It is generic (works for any company), security-conscious and production-ready. Features are added in small steps.

## Stack

- Node.js LTS, TypeScript (strict, ESM)
- Express, Zod
- OpenAI SDK, behind a small provider interface
- Octokit + @octokit/webhooks
- PostgreSQL + pgvector + Drizzle
- pino (logging)
- Vitest (tests)
- Docker + compose
- GitHub Actions, AWS

## Rules

- **Scope:** build only what the current prompt asks. Don't add features, dependencies or files that weren't requested. If something seems needed, ask first.
- **Decision notes:** any change that involves a design choice comes with a decision note in `docs/decisions/NNNN-<kebab-title>.md`, with sections Context / Decision / Alternatives considered / Consequences, written in plain language.
- **Tests:** write Vitest tests for any logic you add. Tests never call real external APIs (LLM, GitHub): use fakes.
- **Security:** never read, print or commit `.env` or any secret. Secrets come only from environment variables. Never log secrets or tokens.
- **Generic:** no company-specific names or assumptions.
- **Git:** never run git commands that change branches, history or the remote (commit, push, merge, rebase, reset, checkout). The developer runs all of those. Read-only commands like `git status` and `git diff` are fine.
- **Conventional commits:** commit messages and PR titles use `feat:`, `fix:`, `chore:`, `docs:`.

## Commands

```sh
npm install           # install dependencies
npm run dev           # run locally with reload (tsx watch), loads .env (copy from .env.example), port 3000 or $PORT
npm run lint          # ESLint (flat config, recommended rules)
npm test              # run Vitest tests once
npm run typecheck     # type-check everything, tests included (tsconfig.json)
npm run build         # compile to dist/, tests excluded (tsconfig.build.json)
npm start             # run the compiled app (node dist/server.js)

docker build -t buildmedic:dev .
docker run --rm --env-file .env -p 3000:3000 buildmedic:dev   # needs the variables from .env.example
```

Before finishing a change, run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` (CI runs the same, plus a Docker build).
