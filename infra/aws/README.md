# AWS setup

This folder documents the AWS resources BuildMedic uses. They were created by hand in the AWS console; they are not yet managed as code. Why we use OIDC instead of stored keys: [decision 0004](../../docs/decisions/0004-use-github-oidc-for-aws-access.md). Why the app runs on ECS Fargate with Express Mode: [decision 0006](../../docs/decisions/0006-run-on-ecs-fargate-with-express-mode.md).

## What exists and why

All resources are in **eu-west-1** (Ireland).

| Resource | Settings | Why |
| --- | --- | --- |
| ECR private repository `buildmedic` | Tag immutability **on**, basic scanning on push | Stores the Docker images. Once a tag is pushed it can't be overwritten, so a tag always means the same image. Basic scanning flags known vulnerabilities. |
| IAM OIDC identity provider `token.actions.githubusercontent.com` | Audience `sts.amazonaws.com` | Lets AWS trust short-lived identity tokens issued by GitHub Actions, so no AWS keys are stored in GitHub. |
| IAM role `buildmedic-github-actions` | Trust policy: [iam/github-oidc-trust-policy.json](iam/github-oidc-trust-policy.json). Permissions: [iam/ecr-push-policy.json](iam/ecr-push-policy.json) and [iam/ecs-deploy-policy.json](iam/ecs-deploy-policy.json) | The role a workflow assumes. Only the `main` branch of `shyammanikandan/buildmedic` can assume it, and that repository is matched by its numeric owner and repo IDs (see [the subject claim](#the-subject-claim-who-the-role-trusts)). The role can push to and pull from the `buildmedic` ECR repository and deploy a new image to the `buildmedic` ECS service (see [ECS deploy permissions](#ecs-deploy-permissions)). |
| ECS Express service `buildmedic` (cluster `default`, Fargate) | Port 3000, health check `/health`, 0.25 vCPU / 0.5 GB, 1 task | Runs the app behind a public HTTPS URL. See [Runtime: ECS Express Mode](#runtime-ecs-express-mode). |
| Secrets Manager secrets `buildmedic/prod/openai-api-key`, `buildmedic/prod/github-webhook-secret`, `buildmedic/prod/api-key` | Injected into the container as environment variables | Keeps secret values out of the image, the repo and the service config. |
| IAM role `buildmedic-ecs-task-execution` | `AmazonECSTaskExecutionRolePolicy` + inline [iam/ecs-task-execution-secrets-policy.json](iam/ecs-task-execution-secrets-policy.json) | Used by ECS to start the task: pull the image, write logs, and read only those three secrets. |

`ACCOUNT_ID` in the JSON files is a placeholder. So is `XXXXXX`, which stands for the random 6-character suffix AWS adds to each secret's ARN. Replace them with the real values when you apply a policy, and never commit the real values.

## The subject claim (who the role trusts)

Every OIDC token from GitHub carries a *subject* (`sub`) that says which repository and branch the workflow ran on. The trust policy only accepts one exact subject. For this repository, GitHub sends it with numeric IDs:

```
repo:<owner>@<ownerId>/<repo>@<repoId>:ref:refs/heads/main
repo:shyammanikandan@86528512/buildmedic@1498143661:ref:refs/heads/main
```

`<ownerId>` and `<repoId>` are GitHub's numeric IDs for the account and the repository. They never change and are never reused. If the subject in the policy doesn't match exactly (for example the name-only form `repo:shyammanikandan/buildmedic:ref:refs/heads/main`), the workflow fails with *Not authorized to perform sts:AssumeRoleWithWebIdentity*.

**Finding the real subject:** AWS records each attempt in CloudTrail, failed ones included.

1. Open CloudTrail in eu-west-1 → **Event history**.
2. Filter by **Event name** = `AssumeRoleWithWebIdentity`.
3. Open the event. `userIdentity.userName` is the exact subject GitHub sent.

When recreating the setup before any attempt exists, the IDs can also be read from the GitHub API: `gh api users/<owner> --jq .id` and `gh api repos/<owner>/<repo> --jq .id`.

**These IDs are not secret.** They're public identifiers, like the names, and grant nothing on their own. Only a token signed by GitHub for this repository's `main` branch matches the policy.

## GitHub repository variables

Set under **Settings → Secrets and variables → Actions → Variables**:

| Variable | Value |
| --- | --- |
| `AWS_ROLE_ARN` | ARN of `buildmedic-github-actions` |
| `AWS_REGION` | `eu-west-1` |
| `ECR_REPOSITORY` | `buildmedic` |
| `ECS_SERVICE_ARN` | ARN of the Express service, `arn:aws:ecs:eu-west-1:<account>:service/default/buildmedic` (ECS console → service overview) |

These are **variables, not secrets**: none of them grants access on its own. The role ARN only works for an OIDC token that comes from this repository's `main` branch.

## Recreate by hand

1. **ECR:** in eu-west-1, create a private repository named `buildmedic`. Set tag immutability to *Immutable* and turn on *Scan on push* (basic scanning).
2. **OIDC provider:** IAM → Identity providers → Add provider → OpenID Connect. Provider URL `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`.
3. **Role:** IAM → Roles → Create role → Custom trust policy. Paste [iam/github-oidc-trust-policy.json](iam/github-oidc-trust-policy.json) with `ACCOUNT_ID` replaced. The `sub` value must use the ID-based format (see [the subject claim](#the-subject-claim-who-the-role-trusts)). Name it `buildmedic-github-actions`.
4. **Permissions:** on the role, add inline policies from [iam/ecr-push-policy.json](iam/ecr-push-policy.json) and [iam/ecs-deploy-policy.json](iam/ecs-deploy-policy.json) with `ACCOUNT_ID` replaced. The ECS policy only matters once the ECS service exists (see [Runtime](#runtime-ecs-express-mode)).
5. **GitHub:** add the repository variables above. `ECS_SERVICE_ARN` can only be set once the ECS service exists.
6. **Test:** run the workflow described below.

## Test the connection

In GitHub, go to **Actions → AWS OIDC check → Run workflow**, choose the `main` branch, and run it. The last step prints the assumed role (`assumed-role/buildmedic-github-actions/...`). Run from any other branch, the workflow is expected to fail, because the role only trusts `main`.

## Deploy workflow

[`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml) builds the image, pushes it to ECR and deploys it to the ECS service. Why it's built this way: [decision 0005](../../docs/decisions/0005-tag-images-with-commit-sha-and-separate-deploy-workflow.md) (image tags, separate workflow) and [decision 0007](../../docs/decisions/0007-auto-deploy-to-ecs-on-merge-to-main.md) (automatic deploy).

**The flow:** merge a PR into `main` → **push image** → **update the service** → **wait until it's healthy**.

**When it runs:** on every push to `main` (every merged pull request), and manually via **Actions → Deploy → Run workflow** on `main`. From any other branch it fails at the credentials step, because the role only trusts `main`.

**Job 1, `push-image`:**

1. Signs in to AWS through OIDC, using the role above.
2. Logs Docker in to ECR.
3. Builds the image for `linux/amd64`.
4. Pushes it as `<registry>/buildmedic:<commit SHA>`.
5. Writes the full image URI to the job summary, and passes it to the next job as an output.

**Job 2, `deploy`** (runs only if `push-image` succeeded):

1. Signs in to AWS through OIDC, with the same role.
2. Reads the cluster and service name from `ECS_SERVICE_ARN`, and notes the task definition that's running now.
3. Reads the service's live configuration (`aws ecs describe-express-gateway-service`).
   - It takes the full `primaryContainer` and replaces **only** the image, using `jq`.
   - It sends the whole `primaryContainer` back (`aws ecs update-express-gateway-service`), so the port, environment variables, secrets and log settings are kept.
   - Sending only an image would risk resetting them (for example the port back to the default 80).
4. Waits until ECS has started a deployment with the new task definition.
5. Waits until the service is stable (`aws ecs wait services-stable`, up to 20 minutes).
6. Waits for the rollout to actually finish, because a stable service isn't the end of a deploy.
   - **Canary and bake time:** ECS Express Mode deploys as a **canary**. It moves some traffic to the new version, then waits a **bake time** (about 3 minutes here) before finishing. `services-stable` can return during the bake, while the rollout is still `IN_PROGRESS`.
   - **Polling:** the job checks the new deployment's `rolloutState` every 15 seconds, for up to 15 minutes, and prints each result in the log.
     - `COMPLETED` (and the new version is the primary deployment) means success.
     - `IN_PROGRESS` means keep waiting.
     - `FAILED`, or the new deployment disappearing from the list (it was replaced), means the job fails with "failed or rolled back".
     - Still `IN_PROGRESS` after 15 minutes means the job fails with a timeout message.
   - **Automatic rollback:** if the new tasks fail their health checks during the canary or the bake time, ECS rolls back to the previous version on its own. The app keeps serving the old version, and the workflow fails.
   - The job watches the deployment of the **new** task definition, not just "the primary deployment". A rollback creates a new primary deployment, running the old version, that completes successfully, and that must not count as success.
7. Writes the image, service, task definition, final rollout state and result to the job summary, even when the deploy failed.

In the worst case the `deploy` job waits about 40 minutes: 5 minutes for the deployment to start, 20 to become stable and 15 for the rollout. Its timeout is 45 minutes.

Only one deploy runs at a time. A running deploy is never cancelled: newer runs wait their turn.

**Tagged with the commit SHA, nothing else.** Each image tag is the full 40-character SHA of the commit it was built from, so you can always tell exactly which code an image contains, and the other way round. Tags are immutable, so a tag can never be overwritten. There is no `latest` tag: it would need to be overwritten on every deploy, and that isn't allowed. Re-running a deploy for a commit whose image is already in ECR fails at the push step, and the `deploy` job is skipped. To redeploy older code, revert the PR instead: that creates a new commit and a new image.

### ECS deploy permissions

[iam/ecs-deploy-policy.json](iam/ecs-deploy-policy.json) is attached to `buildmedic-github-actions` as an inline policy. It allows only what the `deploy` job needs:

| Action | Resource | Why |
| --- | --- | --- |
| `ecs:DescribeExpressGatewayService`, `ecs:UpdateExpressGatewayService`, `ecs:DescribeServices` | Only the `buildmedic` service: `arn:aws:ecs:eu-west-1:ACCOUNT_ID:service/default/buildmedic` | Read the live config, change the image, and watch the deployment. |
| `ecs:RegisterTaskDefinition` | `arn:aws:ecs:eu-west-1:ACCOUNT_ID:task-definition/*` | Changing the image makes ECS register a new task definition revision on our behalf. AWS lists this as a required dependent action of `UpdateExpressGatewayService`. The family name is chosen by Express Mode, so the policy allows any task definition in this account and region. To narrow it, replace `*` with `<family>:*`, using the family from the service's task definition ARN. |
| `iam:PassRole` | Only `buildmedic-ecs-task-execution`, and only when `iam:PassedToService` = `ecs-tasks.amazonaws.com` | The new task definition names the execution role, so the deploy must be allowed to "pass" that role to ECS. |

**Why PassRole is limited:** `iam:PassRole` decides which roles this pipeline can hand to an AWS service. If it were allowed on `*`, anyone able to change the deploy could attach a more powerful role, for example an admin role, to a task and gain its permissions. Limiting it to the one execution role, and only for ECS tasks, means the pipeline can only ever start tasks with the permissions that role already has.

**No action needs `"*"` as the resource.** Every ECS action used here supports resource-level permissions (see AWS's "Actions, resources, and condition keys for Amazon ECS"). The only wildcard is the task-definition family above, and it's still limited to `task-definition` resources in this account and region.

**If a deploy fails with `AccessDenied`:** CloudTrail (Event history, filtered by the role's user name) shows the exact action that was denied. For example, AWS also lists `ecs:CreateGateway` and `ecs:AssociateGatewayWithCluster` as dependent actions of the update. They are left out on purpose, because changing only the image doesn't create or change the gateway. If AWS ever requires one of them, add it scoped as narrowly as possible.

**Why CI and deploy are separate workflows:** CI ([`ci.yml`](../../.github/workflows/ci.yml)) runs lint, typecheck, tests and a Docker build on every pull request. The `main` ruleset only allows merging a pull request whose required `checks` status passed on a branch that is up to date with `main`. So every commit that reaches `main` has already passed CI, and the deploy workflow doesn't run the checks again. CI never gets AWS access, because only `deploy.yml` and the OIDC check ask for an OIDC token, and only on `main`.

## Runtime: ECS Express Mode

The app runs on **ECS Fargate**. The service was created by hand with **ECS Express Mode**, which sets up the load balancer, HTTPS, health checks and scaling. Why: [decision 0006](../../docs/decisions/0006-run-on-ecs-fargate-with-express-mode.md).

### Service

- **Express service `buildmedic`** in cluster **`default`**, eu-west-1.
- **Public HTTPS URL:** generated by Express Mode and deliberately not written here. To find it, open the ECS console → Clusters → `default` → Services → `buildmedic`; the URL is on the service overview.
- **Image:** from ECR, `buildmedic:<commit SHA>`, built and deployed by the [deploy workflow](#deploy-workflow) on every merge to `main`.
- **Container port: 3000.** This matches the default in `src/server.ts` and `EXPOSE 3000` in the Dockerfile.
- **Health check path:** `/health`.
- **Size:** 0.25 vCPU / 0.5 GB, the smallest Fargate size.
- **Auto scaling:** min 1, max 1. Always exactly one task, to keep costs down.

### Configuration

| Name in the container | Source |
| --- | --- |
| `NODE_ENV` | Plain environment variable: `production` |
| `OPENAI_MODEL` | Plain environment variable: `gpt-4.1-mini` |
| `OPENAI_API_KEY` | Secrets Manager: `buildmedic/prod/openai-api-key` |
| `BUILDMEDIC_API_KEY` | Secrets Manager: `buildmedic/prod/api-key` (the key callers send in the `x-api-key` header for `POST /explain`) |
| `GITHUB_WEBHOOK_SECRET` | Secrets Manager: `buildmedic/prod/github-webhook-secret` |

`OPENAI_TIMEOUT_MS` is optional (default 20000) and isn't set in production. The app **refuses to start** if `OPENAI_API_KEY`, `OPENAI_MODEL` or `BUILDMEDIC_API_KEY` is missing. The task then stops right away and the deployment rolls back, so add new variables to the service *before* merging code that needs them.

The deploy workflow copies the service's live container settings and changes only the image, so variables and secrets added in the console are kept on every deploy.

ECS reads the secrets **once, when a task starts**, and passes them in as environment variables. If you change a secret's value, start a new deployment so the task picks it up. Secret values never go in this repo.

### Roles

- **Task execution role `buildmedic-ecs-task-execution`:** used by ECS itself to start the task.
  - The AWS managed policy `AmazonECSTaskExecutionRolePolicy` lets it pull the image from ECR and write logs.
  - The inline policy [iam/ecs-task-execution-secrets-policy.json](iam/ecs-task-execution-secrets-policy.json) lets it read only the three secrets above.
- **Infrastructure role:** created by Express Mode. ECS uses it to manage the load balancer, networking and scaling on our behalf.
- **No task role.** The app doesn't call any AWS APIs yet. When it does, add a task role with only the permissions it needs.

### Troubleshooting

**Read the evidence before changing anything:**

1. **The stopped reason:** service → **Tasks** → filter by *Stopped* → open the task → **Stopped reason**.
2. **The app logs:** the task's **Logs** tab, or the log group in CloudWatch.

Most problems are explained by one of those two. These were the two real issues on the first deploy:

**a) Task stops with `ResourceInitializationError ... AccessDeniedException ... secretsmanager:GetSecretValue`**
- **Cause:** the execution role's inline secrets policy was missing, so ECS couldn't read the secrets and the container never started.
- **Fix:** add the inline policy from [iam/ecs-task-execution-secrets-policy.json](iam/ecs-task-execution-secrets-policy.json), with the real account ID and secret suffixes. Then **start a new deployment**: tasks that already failed don't retry on their own.

**b) Task stops with `Task failed ELB health checks`**
- **Cause:** the service's container port didn't match the port the app listens on. The app logs showed `BuildMedic listening on port 3000`, but the load balancer was checking a different port, so `/health` never answered.
- **Fix:** set the service's container port to **3000**.

### Recreate by hand

Do these steps in order:

1. **Image:** make sure an image exists in ECR. Merge to `main`, or run the Deploy workflow, and note the image URI from the job summary.
2. **Secrets:** in Secrets Manager (eu-west-1), create `buildmedic/prod/openai-api-key`, `buildmedic/prod/github-webhook-secret` and `buildmedic/prod/api-key` (a long random value) as plain-text secrets. Note each secret's full ARN: AWS adds a random 6-character suffix.
3. **Execution role:** in IAM, create the role `buildmedic-ecs-task-execution` for the *Elastic Container Service Task* use case.
   - Attach `AmazonECSTaskExecutionRolePolicy`.
   - Add the inline policy from [iam/ecs-task-execution-secrets-policy.json](iam/ecs-task-execution-secrets-policy.json), replacing `ACCOUNT_ID` and `XXXXXX` with the real values.
4. **Express service:** in ECS, create an Express Mode service named `buildmedic` in cluster `default`:
   - Image: the URI from step 1 (with its SHA tag).
   - Container port `3000`, health check path `/health`.
   - 0.25 vCPU / 0.5 GB, auto scaling min 1 / max 1.
   - Environment variables `NODE_ENV=production` and `OPENAI_MODEL=gpt-4.1-mini`.
   - Secrets `OPENAI_API_KEY`, `BUILDMEDIC_API_KEY` and `GITHUB_WEBHOOK_SECRET` from the three secret ARNs.
   - Task execution role: `buildmedic-ecs-task-execution`.
   - Let Express Mode create the infrastructure role.
   - No task role.
5. **Check:** wait for the deployment to become healthy, then open the service URL plus `/health`. It should return `{"status":"ok",...}`. If it doesn't, see [Troubleshooting](#troubleshooting).
6. **Cost:** make sure the account's budget alert is in place.
