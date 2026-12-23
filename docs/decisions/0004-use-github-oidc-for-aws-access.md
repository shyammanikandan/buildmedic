# 0004: GitHub OIDC for AWS access

**Decision:** workflows get short-lived AWS credentials through OIDC by assuming the role `buildmedic-github-actions`. The role trusts only the `main` branch of this repository (an exact, ID-based subject).

**Why:** the deploy workflow needs AWS access, but a stored key could leak. With OIDC, no AWS keys are stored in GitHub. Only merged code can reach AWS.

**Other option:** an IAM user's access keys in GitHub Secrets. We gave up a quicker setup. Those keys never expire and work anywhere if leaked.
