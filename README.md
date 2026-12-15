# BuildMedic

BuildMedic explains failed CI builds. When a GitHub Actions job fails, it fetches and trims the logs, redacts secrets, looks up relevant runbooks and past failures, and asks an LLM for the likely cause and fix. The result is posted as a comment on the pull request, with a confidence level and sources.

**Status:** early development

Design decisions are recorded in [docs/decisions/](docs/decisions/).
