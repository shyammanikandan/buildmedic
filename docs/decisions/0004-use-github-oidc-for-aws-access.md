# 0004: Use GitHub OIDC for AWS access instead of stored keys

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

BuildMedic will be built into a Docker image and deployed to AWS. GitHub Actions workflows therefore need to act in AWS, starting with pushing images to ECR. The classic approach is to create an IAM user, generate an access key, and paste it into GitHub Secrets. Those keys never expire on their own, work from anywhere, and are a common cause of leaks. We also had to choose an AWS region and decide how images are tagged.

The resources were created by hand in the AWS console. They are documented in [infra/aws/README.md](../../infra/aws/README.md).

## Decision

- **GitHub OIDC instead of stored keys.** AWS trusts GitHub's OIDC identity provider (`token.actions.githubusercontent.com`). During a run, a workflow asks GitHub for a signed token and exchanges it for temporary credentials by assuming the role `buildmedic-github-actions`.
- **Trust limited to one repository and one branch.** The role's trust policy uses `StringEquals` on two claims: the audience must be `sts.amazonaws.com`, and the subject must be exactly `repo:shyammanikandan/buildmedic:ref:refs/heads/main`. Other repositories, forks, pull requests and other branches can't assume the role.
- **Least-privilege permissions.** The role can only log in to ECR and push or pull images in the `buildmedic` repository. `ecr:GetAuthorizationToken` has to be on `"*"` because AWS doesn't support scoping it to one repository.
- **Configuration as repository variables, not secrets.** `AWS_ROLE_ARN`, `AWS_REGION` and `ECR_REPOSITORY` don't grant access on their own.
- **Region eu-west-1 (Ireland).** A mature region with every service we expect to need, and data stays in the EU.
- **Immutable image tags in ECR**, plus basic scanning on push. Once a tag is pushed it can't be overwritten, so a tag (for example a commit SHA) always points to the same image. That gives traceability: you can always tell exactly which code a running container came from.
- A manual workflow, `.github/workflows/aws-oidc-check.yml`, checks the setup by assuming the role and running `aws sts get-caller-identity`.

## Alternatives considered

- **Long-lived IAM access keys in GitHub Secrets.** Quick to set up, but the keys stay valid until someone rotates them by hand. They work from any machine if leaked, through logs, a compromised action or a misconfigured workflow, and they're one more secret to manage. OIDC removes the stored secret entirely.
- **A looser trust condition** (`StringLike` with a wildcard such as `repo:shyammanikandan/buildmedic:*`). Any branch or pull request could then assume the role and push images. We only want code that has been merged to `main` to reach AWS.
- **Mutable tags** (for example, overwriting `latest`). Convenient, but you can no longer tell which build a tag refers to, and an image can be swapped silently.
- **Another region**, such as us-east-1. Also fully featured, but it doesn't keep data in the EU. Nothing in the project needs a US region.

## Consequences

- No AWS keys are stored in GitHub, so there's nothing to rotate and nothing to leak.
- Credentials are short-lived (about an hour by default) and only exist during a workflow run.
- Only workflows running on `main` of this repository can reach AWS. Running the check workflow from any other branch fails, by design.
- **If the repository is renamed or transferred, or the default branch is renamed, the trust policy must be updated**, or workflows will stop being able to assume the role. Using GitHub deployment environments later would also change the token's subject format and need a trust-policy update.
- Every pushed image needs a new, unique tag (for example the commit SHA). Re-pushing an existing tag fails.
- The setup was done by hand and isn't managed as code yet. `infra/aws/README.md` is the source of truth for recreating it.

## Update (2026-12-16): ID-based subject claim

The first run of the check workflow failed with *Not authorized to perform sts:AssumeRoleWithWebIdentity*. CloudTrail showed that GitHub sends this repository's subject with numeric IDs: `repo:shyammanikandan@86528512/buildmedic@1498143661:ref:refs/heads/main`. The trust policy now matches that exact value. It's still a single `StringEquals` with no wildcards, and it replaces the name-only subject shown in the Decision above.

- **This is stronger than matching names alone.** The owner and repo IDs never change and are never reused. If this repository were renamed, deleted, or someone else registered a repository under the same name, the new repository would have different IDs and could not assume the role. This addresses the rename risk noted in the security review.
- The names are still part of the subject, so renaming this repository or account still requires updating the trust policy (as noted in Consequences). How to find the exact subject is described in [infra/aws/README.md](../../infra/aws/README.md#the-subject-claim-who-the-role-trusts).
