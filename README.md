# BuildMedic

BuildMedic explains failed CI builds. When a GitHub Actions job fails, it fetches and trims the logs, redacts secrets, looks up relevant runbooks and past failures, and asks an LLM for the likely cause and fix. The result is posted as a comment on the pull request, with a confidence level and sources.

**Status:** early development

## Run locally

Requires Node.js 22 or newer.

```sh
npm install
npm run dev     # http://localhost:3000
npm test
```

With Docker:

```sh
docker build -t buildmedic:dev .
docker run --rm -p 3000:3000 buildmedic:dev
curl http://localhost:3000/health
```

Design decisions are recorded in [docs/decisions/](docs/decisions/). AWS setup (ECR, GitHub OIDC role) is documented in [infra/aws/README.md](infra/aws/README.md).
