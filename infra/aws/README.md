# AWS setup

All resources are in **eu-west-1** and were created by hand in the AWS console. This file is the source of truth. `ACCOUNT_ID` and `XXXXXX` (the random suffix AWS adds to each secret's ARN) in the JSON files are placeholders: replace them when you apply a policy, and never commit the real values.

## What exists

| Resource | Settings |
| --- | --- |
| ECR repository `buildmedic` | Immutable tags, scan on push |
| IAM OIDC provider `token.actions.githubusercontent.com` | Audience `sts.amazonaws.com` |
| IAM role `buildmedic-github-actions` | Trust: [iam/github-oidc-trust-policy.json](iam/github-oidc-trust-policy.json) (only `main` of this repo). Permissions: [iam/ecr-push-policy.json](iam/ecr-push-policy.json), [iam/ecs-deploy-policy.json](iam/ecs-deploy-policy.json) |
| ECS Express service `buildmedic` (cluster `default`, Fargate) | Port 3000, health check `/health`, 0.25 vCPU / 0.5 GB, min 1 / max 1 task |
| IAM role `buildmedic-ecs-task-execution` | `AmazonECSTaskExecutionRolePolicy` + inline [iam/ecs-task-execution-secrets-policy.json](iam/ecs-task-execution-secrets-policy.json) |
| Secrets Manager: `buildmedic/prod/openai-api-key`, `buildmedic/prod/api-key`, `buildmedic/prod/github-webhook-secret`, `buildmedic/prod/github-token` | Passed to the container as env vars |

The trust policy's subject uses GitHub's numeric IDs: `repo:<owner>@<ownerId>/<repo>@<repoId>:ref:refs/heads/main`. If it doesn't match exactly, the workflow fails with *Not authorized to perform sts:AssumeRoleWithWebIdentity*. CloudTrail (`AssumeRoleWithWebIdentity` events) shows the exact subject GitHub sent.

## GitHub repository variables

| Variable | Value |
| --- | --- |
| `AWS_ROLE_ARN` | ARN of `buildmedic-github-actions` |
| `AWS_REGION` | `eu-west-1` |
| `ECR_REPOSITORY` | `buildmedic` |
| `ECS_SERVICE_ARN` | `arn:aws:ecs:eu-west-1:ACCOUNT_ID:service/default/buildmedic` |

## Container environment

| Variable | Source |
| --- | --- |
| `NODE_ENV` | Plain value: `production` |
| `OPENAI_MODEL` | Plain value: `gpt-4.1-mini` |
| `OPENAI_API_KEY` | Secret `buildmedic/prod/openai-api-key` |
| `BUILDMEDIC_API_KEY` | Secret `buildmedic/prod/api-key` |
| `GITHUB_WEBHOOK_SECRET` | Secret `buildmedic/prod/github-webhook-secret` |
| `GITHUB_TOKEN` | Secret `buildmedic/prod/github-token` |

`GITHUB_WEBHOOK_SECRET` checks the signature of GitHub webhooks. It must match the secret set on the GitHub webhook.

`GITHUB_TOKEN` reads the logs of failed jobs and posts pull request comments. It's a fine-grained personal access token limited to `buildmedic-playground`, the test repository whose builds fail (not this repository), with **Actions: Read-only** and **Pull requests: Read and write**. It expires after 90 days: before then, create a new one, update the secret and start a new deployment.

The app won't start without `OPENAI_API_KEY`, `OPENAI_MODEL`, `BUILDMEDIC_API_KEY`, `GITHUB_WEBHOOK_SECRET` and `GITHUB_TOKEN`, and the deploy then rolls back. Add new variables to the service **before** merging code that needs them. ECS reads secrets only when a task starts, so start a new deployment after changing a secret.

## Deploy

[`deploy.yml`](../../.github/workflows/deploy.yml) runs on every push to `main`. It builds the image, pushes it to ECR tagged with the commit SHA, copies the service's live container settings, changes only the image, and waits until the new version is live. If ECS rolls back or the rollout doesn't finish, the workflow fails and the old version keeps running. To roll back yourself, revert the PR.

## Recreate by hand

1. Create the ECR repository (immutable tags, scan on push).
2. Add the OIDC provider, then create `buildmedic-github-actions` with the trust policy and the two permission policies.
3. Set the GitHub repository variables. Merge to `main`, or run the Deploy workflow, to push a first image.
4. Create the four secrets, and the role `buildmedic-ecs-task-execution` with its two policies.
5. Create the Express service with the settings and environment above, then open `<service URL>/health`.

## Troubleshooting

Check the task's **Stopped reason** (service → Tasks → Stopped) and its logs first.

- `AccessDeniedException ... secretsmanager:GetSecretValue`: the execution role's secrets policy is missing. Add it, then start a new deployment.
- `Task failed ELB health checks`: the container port isn't 3000.
