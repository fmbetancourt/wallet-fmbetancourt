#!/usr/bin/env bash
# Applies branch protection to `main` (research.md R14, contracts/ci-gates.md). Idempotent:
# re-running it sets the same state. Keeps every existing rule and requires the seven gates.
# Run only after the CI workflow has reported each gate at least once.
set -euo pipefail

repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"

gh api --method PUT "repos/${repo}/branches/main/protection" --input - <<'JSON'
{
  "required_status_checks": {
    "strict": true,
    "checks": [
      { "context": "gate-1-install" },
      { "context": "gate-2-typecheck" },
      { "context": "gate-3-lint" },
      { "context": "gate-4-architecture" },
      { "context": "gate-5-unit-coverage" },
      { "context": "gate-6-e2e" },
      { "context": "gate-7-audit" }
    ]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "required_approving_review_count": 0,
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false
  },
  "restrictions": null,
  "required_linear_history": true,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
JSON

gh api "repos/${repo}/branches/main/protection" \
  --jq '.required_status_checks.checks | map(.context)'
