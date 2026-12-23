# 0005: Commit SHA image tags and a separate deploy workflow

**Decision:** images are tagged only with the commit SHA, and ECR tags are immutable. They are pushed by `deploy.yml`, which is separate from `ci.yml`.

**Why:** we need to know which code is running, and this way every image maps to exactly one commit. PR runs shouldn't have AWS access. Only the deploy workflow, which runs on `main`, gets it.

**Other option:** a `latest` tag in one combined workflow. We gave up that simplicity. You couldn't tell which code is running, and PR runs would sit next to AWS permissions.
