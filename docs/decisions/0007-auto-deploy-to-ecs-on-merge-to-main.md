# 0007: Auto-deploy to ECS on merge to main

**Decision:** after pushing the image, `deploy.yml` copies the service's live container settings, changes only the image, and waits until the new version is live. It fails on a rollback or a timeout.

**Why:** every merge goes live without manual steps, and the port, env vars and secrets are never lost.

**Other option:** send only the new image. A shorter command, but it can reset the rest of the container settings.
