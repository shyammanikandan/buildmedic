# 0001: Protected main and pull request workflow

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

BuildMedic is a solo project, but we want to run it the way a production team would. The `main` branch should always be in a working state, and its history should be easy to read: one clear entry per change. There is no CI yet, so for now nothing automatically checks a change before it lands.

## Decision

- `main` is protected by a GitHub ruleset:
  - no direct pushes
  - no force pushes
  - no deletion
  - linear history required
- All changes arrive through pull requests from short-lived branches named with a prefix: `feat/`, `fix/`, `chore/` or `docs/`.
- Squash merge is the only allowed merge method. Branches are deleted automatically after merge.
- Required approvals are set to 0. This is a solo project and GitHub doesn't allow approving your own pull request, so requiring an approval would block every change.
- Once CI exists, its status checks will become required before merging.

## Alternatives considered

- **Pushing directly to main.** Faster, but there is no point where a change is reviewed, no pull request to record why it was made, and it's easy to break `main` by accident.
- **Merge commits or rebase merges.** Merge commits add extra merge entries and break linear history. Rebase merges keep every work-in-progress commit from the branch. Squash merging gives exactly one clean commit per pull request.
- **Requiring 1 approval.** The usual team setting, but with one developer it would block every pull request, because the author can't approve their own.

## Consequences

- Every change needs a branch and a pull request. This is a little slower, but leaves a clear record of what changed and why.
- Each pull request becomes one commit on `main`, so pull request titles must follow conventional commits (`feat:`, `fix:`, `chore:`, `docs:`).
- Until CI exists, nothing blocks a pull request from merging. Follow-up: make CI status checks required as soon as CI is added.
- If collaborators join, revisit the required approvals setting.
