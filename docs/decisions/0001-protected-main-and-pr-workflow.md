# 0001: Protected main and pull requests

**Decision:** `main` is protected; every change comes through a pull request and is squash-merged.

**Why:** `main` always works, and each change is one clear commit with a PR that explains it.

**Other option:** pushing straight to `main`. Faster, but nothing records or checks a change before it lands.
