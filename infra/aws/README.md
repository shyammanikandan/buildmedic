# AWS setup

This folder documents the AWS resources BuildMedic uses. They were created by hand in the AWS console; they are not yet managed as code. Why we use OIDC instead of stored keys: [decision 0004](../../docs/decisions/0004-use-github-oidc-for-aws-access.md). Why the app runs on ECS Fargate with Express Mode: [decision 0006](../../docs/decisions/0006-run-on-ecs-fargate-with-express-mode.md).

## What exists and why

All resources are in **eu-west-1** (Ireland).

| Resource | Settings | Why |
| --- | --- | --- |
| ECR private repository `buildmedic` | Tag immutability **on**, basic scanning on push | Stores the Docker images. Once a tag is pushed it can't be overwritten, so a tag always means the same image. Basic scanning flags known vulnerabilities. |
| IAM OIDC identity provider `token.actions.githubusercontent.com` | Audience `sts.amazonaws.com` | Lets AWS trust short-lived identity tokens issued by GitHub Actions, so no AWS keys are stored in GitHub. |
| IAM role `buildmedic-github-actions` | Trust policy: [iam/github-oidc-trust-policy.json](iam/github-oidc-trust-policy.json). Permissions: [iam/ecr-push-policy.json](iam/ecr-push-policy.json) | The role a workflow assumes. Only the `main` branch of `shyammanikandan/buildmedic` can assume it, and that repository is matched by its numeric owner and repo IDs (see [the subject claim](#the-subject-claim-who-the-role-trusts)). The role can only push to and pull from the `buildmedic` ECR repository. |
| ECS Express service `buildmedic` (cluster `default`, Fargate) | Port 3000, health check `/health`, 0.25 vCPU / 0.5 GB, 1 task | Runs the app behind a public HTTPS URL. See [Runtime: ECS Express Mode](#runtime-ecs-express-mode). |
| Secrets Manager secrets `buildmedic/prod/openai-api-key`, `buildmedic/prod/github-webhook-secret` | Injected into the container as environment variables | Keeps secret values out of the image, the repo and the service config. |
| IAM role `buildmedic-ecs-task-execution` | `AmazonECSTaskExecutionRolePolicy` + inline [iam/ecs-task-execution-secrets-policy.json](iam/ecs-task-execution-secrets-policy.json) | Used by ECS to start the task: pull the image, write logs, and read only those two secrets. |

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

These are **variables, not secrets**: none of them grants access on its own. The role ARN only works for an OIDC token that comes from this repository's `main` branch.

## Recreate by hand

1. **ECR:** in eu-west-1, create a private repository named `buildmedic`. Set tag immutability to *Immutable* and turn on *Scan on push* (basic scanning).
2. **OIDC provider:** IAM → Identity providers → Add provider → OpenID Connect. Provider URL `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`.
3. **Role:** IAM → Roles → Create role → Custom trust policy. Paste [iam/github-oidc-trust-policy.json](iam/github-oidc-trust-policy.json) with `ACCOUNT_ID` replaced. The `sub` value must use the ID-based format (see [the subject claim](#the-subject-claim-who-the-role-trusts)). Name it `buildmedic-github-actions`.
4. **Permissions:** on the role, add an inline policy from [iam/ecr-push-policy.json](iam/ecr-push-policy.json) with `ACCOUNT_ID` replaced.
5. **GitHub:** add the three repository variables above.
6. **Test:** run the workflow described below.

## Test the connection

In GitHub, go to **Actions → AWS OIDC check → Run workflow**, choose the `main` branch, and run it. The last step prints the assumed role (`assumed-role/buildmedic-github-actions/...`). Run from any other branch, the workflow is expected to fail, because the role only trusts `main`.

## Deploy workflow (push image to ECR)

[`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml) publishes the Docker image. Why it's built this way: [decision 0005](../../docs/decisions/0005-tag-images-with-commit-sha-and-separate-deploy-workflow.md).

**When it runs:** on every push to `main` (every merged pull request), and manually via **Actions → Deploy → Run workflow** on `main`. From any other branch it fails at the credentials step, because the role only trusts `main`.

**What it does:**

1. Signs in to AWS through OIDC, using the role above.
2. Logs Docker in to ECR.
3. Builds the image for `linux/amd64`.
4. Pushes it as `<registry>/buildmedic:<commit SHA>`.
5. Writes the full image URI to the run's job summary.

Only one deploy runs at a time. A running deploy is never cancelled: newer runs wait their turn.

**Tagged with the commit SHA, nothing else.** Each image tag is the full 40-character SHA of the commit it was built from, so you can always tell exactly which code an image contains, and the other way round. Tags are immutable, so a tag can never be overwritten. There is no `latest` tag: it would need to be overwritten on every deploy, and that isn't allowed. Re-running a deploy for a commit whose image is already in ECR fails at the push step. That's expected, since the image is already there.

**Why CI and deploy are separate workflows:** CI ([`ci.yml`](../../.github/workflows/ci.yml)) runs lint, typecheck, tests and a Docker build on every pull request. The `main` ruleset only allows merging a pull request whose required `checks` status passed on a branch that is up to date with `main`. So every commit that reaches `main` has already passed CI, and the deploy workflow doesn't run the checks again. CI never gets AWS access, because only `deploy.yml` and the OIDC check ask for an OIDC token, and only on `main`.

## Runtime: ECS Express Mode

The app runs on **ECS Fargate**. The service was created by hand with **ECS Express Mode**, which sets up the load balancer, HTTPS, health checks and scaling. Why: [decision 0006](../../docs/decisions/0006-run-on-ecs-fargate-with-express-mode.md).

### Service

- **Express service `buildmedic`** in cluster **`default`**, eu-west-1.
- **Public HTTPS URL:** generated by Express Mode and deliberately not written here. To find it, open the ECS console → Clusters → `default` → Services → `buildmedic`; the URL is on the service overview.
- **Image:** from ECR, `buildmedic:<commit SHA>`, built by the [deploy workflow](#deploy-workflow-push-image-to-ecr).
- **Container port: 3000.** This matches the default in `src/server.ts` and `EXPOSE 3000` in the Dockerfile.
- **Health check path:** `/health`.
- **Size:** 0.25 vCPU / 0.5 GB, the smallest Fargate size.
- **Auto scaling:** min 1, max 1. Always exactly one task, to keep costs down.

### Configuration

| Name in the container | Source |
| --- | --- |
| `NODE_ENV` | Plain environment variable: `production` |
| `OPENAI_API_KEY` | Secrets Manager: `buildmedic/prod/openai-api-key` |
| `GITHUB_WEBHOOK_SECRET` | Secrets Manager: `buildmedic/prod/github-webhook-secret` |

ECS reads the secrets **once, when a task starts**, and passes them in as environment variables. If you change a secret's value, start a new deployment so the task picks it up. Secret values never go in this repo.

### Roles

- **Task execution role `buildmedic-ecs-task-execution`:** used by ECS itself to start the task.
  - The AWS managed policy `AmazonECSTaskExecutionRolePolicy` lets it pull the image from ECR and write logs.
  - The inline policy [iam/ecs-task-execution-secrets-policy.json](iam/ecs-task-execution-secrets-policy.json) lets it read only the two secrets above.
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
2. **Secrets:** in Secrets Manager (eu-west-1), create `buildmedic/prod/openai-api-key` and `buildmedic/prod/github-webhook-secret` as plain-text secrets. Note each secret's full ARN: AWS adds a random 6-character suffix.
3. **Execution role:** in IAM, create the role `buildmedic-ecs-task-execution` for the *Elastic Container Service Task* use case.
   - Attach `AmazonECSTaskExecutionRolePolicy`.
   - Add the inline policy from [iam/ecs-task-execution-secrets-policy.json](iam/ecs-task-execution-secrets-policy.json), replacing `ACCOUNT_ID` and `XXXXXX` with the real values.
4. **Express service:** in ECS, create an Express Mode service named `buildmedic` in cluster `default`:
   - Image: the URI from step 1 (with its SHA tag).
   - Container port `3000`, health check path `/health`.
   - 0.25 vCPU / 0.5 GB, auto scaling min 1 / max 1.
   - Environment variable `NODE_ENV=production`.
   - Secrets `OPENAI_API_KEY` and `GITHUB_WEBHOOK_SECRET` from the two secret ARNs.
   - Task execution role: `buildmedic-ecs-task-execution`.
   - Let Express Mode create the infrastructure role.
   - No task role.
5. **Check:** wait for the deployment to become healthy, then open the service URL plus `/health`. It should return `{"status":"ok",...}`. If it doesn't, see [Troubleshooting](#troubleshooting).
6. **Cost:** make sure the account's budget alert is in place.
