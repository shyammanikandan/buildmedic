# 0005: Commit SHA image tags and a separate deploy workflow

**Decision:** images are tagged only with the commit SHA (ECR tags are immutable), and pushed by `deploy.yml`, separate from `ci.yml`.

**Why:** every image maps to exactly one commit. Only the deploy workflow, which runs on `main`, gets AWS access.

**Other option:** a `latest` tag in one combined workflow. Simpler, but you can't tell which code is running, and PR runs would sit next to AWS permissions.
