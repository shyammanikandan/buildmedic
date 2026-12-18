# 0005: Tag images with the commit SHA and push from a separate deploy workflow

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

AWS access from GitHub Actions works through OIDC ([0004](0004-use-github-oidc-for-aws-access.md)), and the ECR repository `buildmedic` has immutable tags. The next step toward running BuildMedic on AWS is to publish the Docker image to ECR whenever `main` changes. We need to decide how images are tagged, and how publishing relates to the existing CI workflow ([0003](0003-use-github-actions-for-ci.md)).

The `main` ruleset already requires the CI `checks` status to pass on a branch that is up to date with `main` before a pull request can merge ([0001](0001-protected-main-and-pr-workflow.md)).

## Decision

- **A separate workflow, `.github/workflows/deploy.yml`**, runs on every push to `main` and on manual dispatch. It has one job, `push-image`: checkout, assume the AWS role through OIDC, log in to ECR, build the image for `linux/amd64`, push it, and write the image URI to the job summary.
- **Each image is tagged only with the full commit SHA** (`<registry>/buildmedic:<sha>`). There is no `latest` tag.
- **Deploys never overlap and are never cancelled.** They use `concurrency: deploy` with `cancel-in-progress: false`, so a newer deploy waits for the running one to finish.
- **The image is built for `linux/amd64`** explicitly, so it matches the platform it will run on in AWS regardless of the runner.
- **Least privilege stays in place.** Only this workflow (and the manual OIDC check) requests `id-token: write`. CI keeps `contents: read` only.

## Alternatives considered

- **A mutable `latest` tag** (alone or alongside the SHA).
  - It's convenient: deploy targets can always point at `latest`.
  - It's incompatible with immutable tags: we'd have to turn immutability off, and then any push could silently replace what `latest` means.
  - You could no longer tell which commit is running, and rolling back to "the previous `latest`" is ambiguous.
  - With SHA tags, every image is traceable and a rollback means deploying an older SHA.
- **A single workflow where a `deploy` job `needs: checks`.**
  - It keeps everything in one file, and deploy waits for the checks in the same run.
  - But the workflow runs on pull requests too, so it would have to grant `id-token: write` (or carefully split permissions per job) in a file that also runs PR code.
  - Its conditions get more complex, since deploy must run only on `main` pushes.
  - It would also re-run all checks on `main` after merge, which the required, up-to-date status check already guarantees.
  - Separate workflows keep each permission set small and each file easy to read.

## Consequences

- Every image maps to exactly one commit, and back. The job summary shows the exact URI to deploy.
- Pushing the same SHA twice fails, because the tag is immutable. Re-running a successful deploy for the same commit fails at the push step. That's expected and harmless: the image is already in ECR.
- The image is built twice per change: once in CI (to verify it) and once in deploy (to publish it). We accept that for simplicity. Promoting the exact CI-built image would need a registry or artifact handoff.
- The guarantee that only tested code is deployed depends on the `main` ruleset continuing to require the `checks` status on an up-to-date branch. Loosening that rule would weaken deploys too.
- ECR keeps every image. A lifecycle policy to expire old images will be needed later.
- "Deploy" currently means "publish an image". Running it (for example on ECS) is a later step that will consume these SHA-tagged URIs.
