# 0006: Run on ECS Fargate with Express Mode

**Decision:** the app runs as one ECS Express Mode service on Fargate (0.25 vCPU / 0.5 GB, one task) in eu-west-1.

**Why:** it provides HTTPS, a load balancer and health checks with no servers to patch, and the app stays a normal long-running process.

**Other option:** Lambda. No idle cost, but slow LLM work after a quick reply would need a queue and a second function.
