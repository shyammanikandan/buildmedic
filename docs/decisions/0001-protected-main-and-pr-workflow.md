# 0001: Protected main and pull requests

**Decision:** `main` is protected. Every change comes through a pull request and is squash-merged.

**Why:** merging to `main` deploys to production, so `main` must always work. A pull request gives a place to review the change and run the checks first. Each change ends up as one clear commit, with a PR that explains it.

**Other option:** pushing straight to `main`. We gave up that speed because nothing would record or check a change before it lands.
