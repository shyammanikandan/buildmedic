# 0002: Container image and graceful shutdown

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

BuildMedic will run as a container in production (Docker locally, AWS later). The image should be small, contain only what's needed to run, and be safe by default. Orchestrators such as ECS, Kubernetes or a plain `docker stop` stop a container by sending it SIGTERM, waiting a while, and then killing it. If the app ignores SIGTERM or dies instantly, requests in progress (like a webhook delivery) are cut off.

## Decision

1. **Multi-stage build.** A build stage installs all dependencies and compiles TypeScript. The final stage installs production dependencies only and copies in the compiled `dist/`. Compilers, type definitions, test tools and source files never reach the final image.
2. **`node:22-alpine` base image.** Node 22 is an LTS release. Alpine is a minimal Linux, so the image is small and has fewer packages that could contain vulnerabilities.
3. **Run as the non-root `node` user.** The official Node image already includes this user. If someone breaks into the process, they don't get root inside the container.
4. **Exec-form `CMD ["node", "dist/server.js"]`.** Node runs directly as the container's main process (PID 1), so it receives SIGTERM itself.
5. **Graceful shutdown in `src/server.ts`.** On SIGTERM or SIGINT, the server logs that shutdown started, stops accepting new connections, lets in-flight requests finish, and exits with code 0. If that takes more than 10 seconds, it exits with code 1, so a stuck request can't hold up shutdown forever. 10 seconds also fits inside Docker's default stop grace period.

## Alternatives considered

- **Single-stage build** (build and run in one image). Simpler Dockerfile, but the image would carry the TypeScript compiler, dev dependencies and source code: larger, slower to pull, and more to patch.
- **Other base images:**
  - `node:22` (Debian, full): best compatibility, but several hundred MB larger with many unneeded packages.
  - `node:22-slim` (Debian, trimmed): a good middle ground, still bigger than Alpine. Worth switching to if a native dependency doesn't work with Alpine's musl C library.
  - Distroless: even smaller and has no shell, but harder to debug, and Alpine is enough for now.
- **Running as root** (the default). Nothing to configure, but a compromised process would have full control inside the container. No upside for this app.
- **Other ways to start the process:**
  - Shell-form `CMD node dist/server.js`: runs under `/bin/sh`, which becomes PID 1 and doesn't pass SIGTERM on to node. The app never sees the signal and is killed after the grace period.
  - `CMD ["npm", "start"]`: npm sits between the container and node, adds startup time, and doesn't reliably forward signals.
  - Adding an init process such as `tini`: handles signals and cleans up zombie processes, but we only run one process, so it isn't needed yet.
- **Other shutdown behaviours:**
  - Exit immediately on SIGTERM: drops in-flight requests, for example a webhook halfway through being processed.
  - Wait for requests with no time limit: one stuck request would block shutdown until the orchestrator force-kills the container, and that would hide the problem.

## Consequences

- The final image holds only Node, production dependencies and compiled JavaScript.
- Native modules added later must support Alpine (musl). If one doesn't, switch to `node:22-slim`.
- Files the app writes must go somewhere the `node` user can write to.
- Node is PID 1 with no init process. That's fine for one process. If child processes are added later, use `docker run --init` or add `tini`.
- Shutdown takes at most about 10 seconds. Requests taking longer are cut off and the exit code is 1, which makes the problem visible.
- Build config: `tsconfig.json` includes test files so `npm run typecheck` checks them. `tsconfig.build.json` extends it and leaves tests out, so `npm run build` (and therefore the image) contains no test code.
