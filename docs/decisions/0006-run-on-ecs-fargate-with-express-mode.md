# 0006: Run BuildMedic on ECS Fargate using Express Mode

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

BuildMedic receives webhooks from GitHub when a build fails. To run it for real we need:

- **A public HTTPS endpoint** that GitHub can send webhooks to.
- **Fast replies, then work that keeps running.** GitHub expects a quick reply to each webhook delivery. The real work comes after that reply: fetching logs, calling the LLM and posting a PR comment. So the app must keep running after it replies, not be frozen or shut down.
- **To run our existing Docker image**, the one pushed to ECR by the deploy workflow ([0005](0005-tag-images-with-commit-sha-and-separate-deploy-workflow.md)).
- **Low cost.** Traffic is low and the budget is limited.

## Decision

- **Run the app on ECS Fargate**, set up with **ECS Express Mode** in eu-west-1. It's one Express service, `buildmedic`, in cluster `default`.
  - Express Mode provides the public HTTPS URL, the load balancer, health checks (on `/health`) and scaling, with no servers for us to manage.
  - The container is a normal long-running process, so it can reply to a webhook straight away and keep working afterwards.
- **The smallest size:** 0.25 vCPU / 0.5 GB, with auto scaling fixed at min 1, max 1.
- **Secrets** (`OPENAI_API_KEY`, `GITHUB_WEBHOOK_SECRET`) live in Secrets Manager. ECS injects them as environment variables when a task starts.
  - The task execution role `buildmedic-ecs-task-execution` can read only those two secrets.
- **No task role yet**, because the app doesn't call AWS APIs.
- Everything was created by hand and is documented in [infra/aws/README.md](../../infra/aws/README.md).

## Alternatives considered

- **EC2 (a virtual server we run ourselves).**
  - The cheapest option at this size.
  - But we would have to patch and manage the server ourselves: the operating system, Docker, TLS certificates, restarts and monitoring.
  - That's ongoing work and a security risk if patching slips.
- **Lambda.**
  - Pay per request, with no idle cost for compute.
  - But a function is meant to finish once it has replied. Replying fast to GitHub while doing slow LLM work would need a queue and a second function to split the two.
  - That's more moving parts, and it doesn't fit the long-running Express server we already have.
- **App Runner.**
  - Would have been the simplest "run this container with HTTPS" option.
  - But it has been closed to new customers since April 30, 2026.

## Consequences

- **No servers to patch.** AWS runs the underlying hosts. We only maintain our image.
- **Cost:** about **$30/month**, mostly from the always-on load balancer rather than the task itself. An account budget alert watches it.
- **Smallest task size.** Memory may become tight once log processing, RAG and LLM calls are added. Watch memory use and resize if needed.
- **One task.** There's no redundancy, and a deployment or crash causes a short gap. GitHub reports failed webhook deliveries and they can be redelivered. That's acceptable at this stage.
- **Secrets are read only when a task starts.** Changing a secret's value needs a new deployment before the app sees it.
- **The setup is manual.** Recreating it relies on the README steps until it's managed as code.
- **Updating the running service to a new image isn't automated yet.** The deploy workflow only pushes the image to ECR.
