# AWS setup

This folder documents the AWS resources BuildMedic uses. They were created by hand in the AWS console; they are not yet managed as code. Why we use OIDC instead of stored keys: [decision 0004](../../docs/decisions/0004-use-github-oidc-for-aws-access.md).

## What exists and why

All resources are in **eu-west-1** (Ireland).

| Resource | Settings | Why |
| --- | --- | --- |
| ECR private repository `buildmedic` | Tag immutability **on**, basic scanning on push | Stores the Docker images. Once a tag is pushed it can't be overwritten, so a tag always means the same image. Basic scanning flags known vulnerabilities. |
| IAM OIDC identity provider `token.actions.githubusercontent.com` | Audience `sts.amazonaws.com` | Lets AWS trust short-lived identity tokens issued by GitHub Actions, so no AWS keys are stored in GitHub. |
| IAM role `buildmedic-github-actions` | Trust policy: [iam/github-oidc-trust-policy.json](iam/github-oidc-trust-policy.json). Permissions: [iam/ecr-push-policy.json](iam/ecr-push-policy.json) | The role a workflow assumes. Only the `main` branch of `shyammanikandan/buildmedic` can assume it, and that repository is matched by its numeric owner and repo IDs (see [the subject claim](#the-subject-claim-who-the-role-trusts)). The role can only push to and pull from the `buildmedic` ECR repository. |

`ACCOUNT_ID` in the JSON files is a placeholder. Replace it with the real AWS account ID when you apply a policy, and never commit the real value.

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
