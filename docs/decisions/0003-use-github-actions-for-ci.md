# 0003: Use GitHub Actions for CI

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

`main` is protected and every change arrives through a pull request (see [0001](0001-protected-main-and-pr-workflow.md)). Required approvals are 0, so until now nothing checked a change before it merged. That note said CI status checks would become required once CI existed. We need an automatic check that the code lints, type-checks, passes its tests, compiles, and still builds into a Docker image.

## Decision

- **GitHub Actions** runs CI from `.github/workflows/ci.yml`, on every pull request to `main` and every push to `main`.
- **One job, `checks`**, on `ubuntu-latest`. Steps in order: checkout, set up Node.js, `npm ci`, lint, typecheck, test, build, then `docker build -t buildmedic:ci .`.
- **Least-privilege permissions:** the workflow sets `permissions: contents: read`. By default the token GitHub gives a workflow can do much more, such as write to the repo or comment on PRs. CI only needs to read the code. If a step or a dependency were compromised, it could read the repo but not change anything.
- **Concurrency:** runs are grouped by workflow and branch or PR ref, and a new push cancels the older run still in progress. Only the latest commit matters, and this saves runner time.
- **Node version matches the Dockerfile** (22), so CI tests the same major version that runs in production. `cache: npm` speeds up installs.
- **Build the Docker image in CI, without pushing.** This catches a broken Dockerfile or `.dockerignore`, or a build that only works on a developer's machine, before it reaches `main`. Nothing is pushed, so CI needs no registry credentials.
- **ESLint**, with flat config `eslint.config.js` and ESLint + typescript-eslint recommended rules only, so the setup stays small.
- **TypeScript pinned to `~6.0.3`.** typescript-eslint doesn't support TypeScript 7 yet (its peer range is `<6.1.0`), and `npm ci` would fail on the mismatch.

## Alternatives considered

- **Another CI service** (CircleCI, GitLab CI, Jenkins). The code, pull requests and rulesets are already on GitHub. Actions needs no extra account, secrets or webhooks, and its results show up directly as PR status checks.
- **Separate parallel jobs** for lint, test, build and so on. A bit faster wall-clock time, but each job repeats checkout and install. With such a small codebase, one job is simpler and gives one status check to require.
- **A matrix over several Node versions.** We ship one Node version, the one in the Dockerfile, so testing others adds time without protecting anything we run.
- **`docker/build-push-action` with layer caching.** Faster repeat builds, but more setup and another third-party action. A plain `docker build` is enough until build time becomes a problem.
- **Type-aware lint rules** (`recommendedTypeChecked`). They catch more, but they're slower and need extra config. We can turn them on later.
- **Keeping TypeScript 7 and skipping ESLint.** That avoids the downgrade, but we'd have no linting at all. Forcing the install with `legacy-peer-deps` would be an unsupported setup that could break.

## Consequences

- Every PR gets a `checks` status. **Follow-up for the developer:** add `checks` as a required status check in the `main` ruleset, which completes what 0001 planned.
- The workflow can't write to the repo. Later steps that need more (for example deployment) must ask for the extra permissions explicitly, preferably only on the job that needs them.
- The Docker build has no layer cache yet, so it runs from scratch each time. That's fine at this size.
- When the Node major version changes, update the Dockerfile and `ci.yml` together.
- TypeScript stays on 6.0 until typescript-eslint supports 7. Revisit then.
- No deployment happens in CI yet.
