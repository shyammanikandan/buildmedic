# 0011: Use a fine-grained GitHub token

**Decision:** BuildMedic reads job logs and posts pull request comments with a fine-grained personal access token. The token is limited to one repository, `buildmedic-playground`, the test repository whose builds fail.

**Why:** downloading a job log and posting a comment need a GitHub login. This token is quick to set up and has little access.

**Other option:** a GitHub App. We gave up access that isn't tied to a person, and our token expires after 90 days. The App wasn't chosen because it takes more work to set up.
