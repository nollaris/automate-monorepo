# Protecting `main`

`main` should only receive reviewed, passing changes through pull requests. Apply this policy as an active GitHub repository ruleset; a file in the repository or a local Git setting cannot enforce branch protection for other contributors.

## Recommended ruleset

In the repository's **Settings → Rules → Rulesets**, create a branch ruleset with:

- **Enforcement status:** Active
- **Target branches:** Include `refs/heads/main`
- **Require a pull request before merging:** enabled
  - Require at least **1 approval**
  - Dismiss stale approvals when new commits are pushed
  - Require all review conversations to be resolved
- **Require status checks to pass:** select the checks that run the project's tests, lint, type checks, and build after confirming their exact names in GitHub
- **Block force pushes:** enabled (GitHub's non-fast-forward restriction)
- **Restrict deletions:** enabled
- **Bypass list:** empty, so the rules also apply to administrators and maintainers

Do not add status checks that have not been observed on successful pull requests: GitHub needs the exact check names, and a nonexistent check can prevent every merge. If CI checks are not yet available, add them to the ruleset once CI is configured.

## Contributor workflow

Create a short-lived branch from `main`, push it, and open a pull request. Merge only after required reviews and checks pass. Do not push directly to `main`, rewrite its history, or delete it.

This policy is not active until a repository administrator creates and activates the ruleset in GitHub. Verify it by checking that the ruleset targets `main`, has no bypass actors, and blocks direct pushes, force pushes, and branch deletion.
