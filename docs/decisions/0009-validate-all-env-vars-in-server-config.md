# 0009: Validate all environment variables in server-config.ts

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

Environment variables were validated in three files. The `OPENAI_*` schema lived in `src/llm/openai-client.ts`, a generic `parseEnv` helper lived in `src/config/env.ts`, and `src/config/server-config.ts` joined the two. There was also a second, test-only way to read OpenAI settings. To add or change a variable, you had to look in several places.

## Decision

All variables are declared in one Zod schema in `src/config/server-config.ts`. `loadServerConfig` validates them there and reports every problem in one error. The OpenAI client only takes an already validated `OpenAIConfig`. `src/config/env.ts` is removed.

The error messages and their order are unchanged.

## Alternatives considered

- **Keep a schema per module (OpenAI, auth, ...) and merge them.** This makes sense once there are many modules with their own settings. Today there are only four variables, so it was an extra layer.
- **Keep the generic `parseEnv` helper.** After the change it had only one caller.

## Consequences

- Adding a variable means editing one schema, as CLAUDE.md already says.
- The `llm/` module no longer knows about environment variables.
- If the settings grow a lot, the schema may need to be split again.
