# 0003: GitHub Actions for CI

**Decision:** one CI job, `checks`, runs lint, typecheck, tests, build and a Docker build on every PR. It's a required status check on `main`.

**Why:** the code and PRs are already on GitHub, and one job gives one check to require.

**Other option:** another CI service, or one job per step. Both mean more setup for a project this small.
