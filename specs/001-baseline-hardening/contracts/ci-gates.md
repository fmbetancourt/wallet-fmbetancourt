# Contract: CI Quality Gates

**Consumers**: GitHub branch protection on `main` (required status checks), the maintainer's
local workflow, and future features' plans.

The gate `id` below is the GitHub Actions job `name:`. **Renaming a gate is a breaking change**:
it requires updating `scripts/apply-branch-protection.sh` in the same PR. If you forget,
`main` is left blocked waiting for a check that will never report.

| # | Gate id (required check) | Local command | What fails it | Constitution |
|---|---|---|---|---|
| 1 | `gate-1-install` | `pnpm install --frozen-lockfile` | Lockfile out of sync; `package-lock.json` or `yarn.lock` present; `packageManager` mismatch | Stack |
| 2 | `gate-2-typecheck` | `pnpm typecheck` | Any `tsc --noEmit` error under strict settings (src, test, scripts, config files) | VIII |
| 3 | `gate-3-lint` | `pnpm lint && pnpm format:check` | Any ESLint error **or warning**; any Prettier diff | VIII |
| 4 | `gate-4-architecture` | `pnpm arch:check` | Any dependency-cruiser rule violation (see data-model §3) | I |
| 5 | `gate-5-unit-coverage` | `pnpm test:cov` | Failing unit/contract/meta/architecture-fixture test; coverage below thresholds (≥ 90% domain/application when present, ≥ 80% global) | III |
| 6 | `gate-6-e2e` | `pnpm db:up && pnpm test:e2e` | Failing e2e test against a real MongoDB replica set; app image fails to build or `/health/ready` ≠ 200 under `docker compose up` (CI) | III |
| 7 | `gate-7-audit` | `pnpm audit:check` | Expired or malformed audit exception; any unexcepted high/critical advisory | V |

**Aggregate local command**: `pnpm verify` runs gates 2, 3, 4, 5 and 7 in that order and stops at
the first failure. Gate 6 needs the database and runs on its own.

**Workflow-level guarantees**:

- Triggers: `pull_request` → `main`, `push` to any branch except `main`, and
  `workflow_dispatch`.
- `permissions: contents: read` only.
- `concurrency: ci-${{ github.ref }}` with `cancel-in-progress: true`.
- Runtime version read from `.nvmrc`; pnpm version read from `package.json#packageManager`.
- pnpm store cached by lockfile hash.
- Third-party actions pinned to a commit SHA.
- Target duration: full pipeline ≤ 10 min with warm cache (SC-003).

**Branch protection after first green run** (`scripts/apply-branch-protection.sh`):

- `required_status_checks: { strict: true, contexts: [the 7 gate ids] }`.
- All existing settings stay as they are: PR required with 0 approvals, `enforce_admins`,
  linear history, conversation resolution, no force pushes and no deletions.
