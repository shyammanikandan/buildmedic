# 0007: Auto-deploy to ECS on merge to main

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

Every merge to `main` already builds an image and pushes it to ECR, tagged with the commit SHA ([0005](0005-tag-images-with-commit-sha-and-separate-deploy-workflow.md)). The app runs on an ECS Express Mode service ([0006](0006-run-on-ecs-fargate-with-express-mode.md)). Until now, getting a new image onto that service was a manual step in the console.

Only tested code reaches `main`: the ruleset requires the CI `checks` to pass on an up-to-date branch ([0001](0001-protected-main-and-pr-workflow.md), [0003](0003-use-github-actions-for-ci.md)).

The service's configuration includes the container port, environment variables and secret references. An update must not lose any of these.

## Decision

- **Deploy automatically.** `.github/workflows/deploy.yml` gets a second job, `deploy`, that runs after `push-image` and deploys the new image to the `buildmedic` service.
- **Change only the image.** The job reads the live configuration with `aws ecs describe-express-gateway-service`, copies the full `primaryContainer`, replaces only `image` (using `jq`), and sends the whole `primaryContainer` back with `aws ecs update-express-gateway-service`.
- **Wait for a healthy result.** The job waits until the service is stable (`aws ecs wait services-stable`, up to 20 minutes). It then checks that the new task definition is the one live and that its rollout completed. Otherwise the workflow fails. This extra check is needed because a deployment that fails its health checks and is rolled back also ends up "stable".
- **Same identity, least privilege.** The job uses the same OIDC role, `buildmedic-github-actions`.
  - The role gets a new inline policy that is limited to the `buildmedic` service (plus registering task definitions).
  - `iam:PassRole` is limited to `buildmedic-ecs-task-execution`, passed to `ecs-tasks.amazonaws.com` only.
- **One deploy at a time, never cancelled halfway.** Deploys share the concurrency group `deploy`, with `cancel-in-progress: false`.
- **The service is identified by a repository variable**, `ECS_SERVICE_ARN`, so it isn't hard-coded in the workflow.

## Alternatives considered

- **Manual deploys from the console.**
  - We'd fully control when code goes live.
  - But every merge needs someone to remember to log in, pick the right image and click deploy. It's easy to forget, easy to choose the wrong tag, and it leaves no record next to the code.
  - It also means people need console permissions to change the service.
- **A deploy that only sends the new image** (`update-express-gateway-service` with just `image` in `primaryContainer`).
  - A simpler command.
  - But `primaryContainer` is a single structure: sending it with only an image risks replacing the existing one. That could wipe the port (back to the default 80), the environment variables and the secrets. The service would then fail its health checks or start without its secrets.
  - Reading the live configuration and changing just the image avoids that.

## Consequences

- **Every merge to `main` goes live.** Merging a PR is a release decision. There's no separate approval step.
- **A failed health check fails the workflow.** The Deploy run shows red, and its job summary shows which image and task definition were involved. ECS keeps (or rolls back to) the previous healthy version, so the app keeps running.
- **Rollback means reverting the PR.** Merging the revert builds a new image of the previous code and deploys it the same way. Image tags are immutable, so we don't re-push old tags.
- The deploy waits up to about 25 minutes in the worst case. With one deploy at a time, a quick series of merges queues up.
- The `deploy` job depends on the Express Mode CLI commands and field names (`activeConfigurations[0].primaryContainer`). If AWS changes them, the job fails loudly instead of deploying something wrong.
- The role can now change the running service, so its trust policy (only `main` of this repository) matters even more.

## Update (2026-12-18): canary bake time

The first real deploy succeeded, but the workflow reported it as failed. ECS Express Mode deploys as a canary with a bake time (about 3 minutes) after the traffic shift. The deployment's `rolloutState` therefore stays `IN_PROGRESS` for a while after `services-stable` returns, and the verify step read it only once.

- **The verify step now polls.** It checks the new deployment's `rolloutState` every 15 seconds, for up to 15 minutes, and prints each result. `COMPLETED` is success, and `IN_PROGRESS` means keep waiting. It fails only when the state is `FAILED`, when the new deployment has been replaced, or on timeout, and the message says which.
- **It watches our deployment, not "the primary one".** During an automatic rollback, ECS creates a new primary deployment that runs the previous version and completes successfully. Following only the primary would report a rollback as a success.
- **Consequences:** a successful deploy now takes a few minutes longer, because of the bake time. The worst-case wait is about 40 minutes (the job timeout is now 45), which replaces "about 25 minutes" above. The job summary also shows the final rollout state.
