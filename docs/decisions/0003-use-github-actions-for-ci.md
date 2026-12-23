# 0003: GitHub Actions for CI

**Decision:** one GitHub Actions job, `checks`, runs lint, typecheck, tests, build and a Docker build on every PR. It's a required status check on `main`.

**Why:** each change needs to be checked before it reaches `main`. The code and PRs are already on GitHub, so the checks run there too. One job gives one check to require.

**Other option:** another CI service, or one job per step. Both mean more setup, which isn't worth it for a project this small.
