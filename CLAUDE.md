# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

BuildMedic is a Node.js + TypeScript backend service (Express 5), built step by step. Only the skeleton exists so far: one `GET /health` route. The developer is learning, so explain each decision simply: say what you chose, why, and one alternative if necessary.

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
- `npm test`: `vitest run`, which runs once and exits.
  - Single file: `npx vitest run tests/health.test.ts`
  - Single test by name: `npx vitest run -t "returns 200"`
  - Watch mode: `npx vitest`
- `npm run lint`: `eslint .`
- `npm run format`: `prettier --write .`. To check without writing, run `npx prettier --check .`.
- Type-check everything, including tests: `npx tsc -p tsconfig.json`. `npm run build` checks only `src/`.

## Architecture and conventions

- **App vs server split.** `src/app.ts` builds and exports the Express `app` but never calls `listen()`. `src/server.ts` is the only entry point that starts a server. Tests import `app` directly and drive it with supertest, so no real port is opened. Keep `listen()` and other startup side effects out of `app.ts`.
- **ESM throughout** (`"type": "module"`, `module: NodeNext`). Relative imports must use the `.js` extension even from `.ts` files, e.g. `import { app } from "./app.js"`. `verbatimModuleSyntax` is on, so type-only imports need `import type`.
- **Two tsconfigs.**
  - `tsconfig.json` covers `src` and `tests` with `noEmit`. The editor and ESLint use it.
  - `tsconfig.build.json` extends it and emits only `src` into `dist/`.
  - TypeScript 6 doesn't load `@types` packages automatically. `types: ["node"]` is set explicitly, so a new global type package must be added to that list.
- **Tests** live in `tests/`, outside `src/`, so they never end up in `dist/`.
- **ESLint** uses the flat config (`eslint.config.js`) with typescript-eslint `recommendedTypeChecked`, which needs type information. Its `projectService` resolves files through `tsconfig.json`. A new lint-able file outside `src/` and `tests/`, such as a root-level `.js` or `.ts` config, must either be added to `tsconfig.json` `include` or to `allowDefaultProject`. `eslint-config-prettier` must stay the last entry so that Prettier alone owns formatting. Don't add `eslint-plugin-prettier`.
