# 0004: GitHub OIDC for AWS access

**Decision:** workflows get short-lived AWS credentials through OIDC by assuming the role `buildmedic-github-actions`. The role trusts only the `main` branch of this repository (an exact, ID-based subject).

**Why:** no AWS keys are stored in GitHub, and only merged code can reach AWS.

**Other option:** an IAM user's access keys in GitHub Secrets. Quick to set up, but they never expire and work anywhere if leaked.
