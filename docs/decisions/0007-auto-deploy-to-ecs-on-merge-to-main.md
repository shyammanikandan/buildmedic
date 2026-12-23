# 0007: Auto-deploy to ECS on merge to main

**Decision:** after pushing the image, `deploy.yml` copies the service's live container settings and changes only the image. It then waits until the new version is live. It fails on a rollback or a timeout.

**Why:** every merge goes live without manual steps. Copying the live settings means the port, env vars and secrets are never lost.

**Other option:** send only the new image. We gave up a shorter command. It can reset the rest of the container settings.
