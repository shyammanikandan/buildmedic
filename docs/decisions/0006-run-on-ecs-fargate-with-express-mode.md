# 0006: Run on ECS Fargate with Express Mode

**Decision:** the app runs as one ECS Express Mode service on Fargate in eu-west-1. It has one task with 0.25 vCPU and 0.5 GB of memory.

**Why:** the app needs HTTPS, a load balancer and health checks. Express Mode provides them with no servers to patch. The app stays a normal long-running process.

**Other option:** Lambda. We gave up having no idle cost. Slow LLM work after a quick reply would need a queue and a second function.
