# Quickstart & Validation Guide: Project Baseline Hardening

**Spec**: [spec.md](./spec.md) | **Gates**: [contracts/ci-gates.md](./contracts/ci-gates.md) |
**Config**: [contracts/configuration.md](./contracts/configuration.md) |
**Health API**: [contracts/health-api.yaml](./contracts/health-api.yaml)

Use this guide to prove the feature works end to end. Each scenario maps to a spec requirement
or success criterion.

## Prerequisites

- Node.js matching `.nvmrc` (v26.x): `nvm use`.
- pnpm 12, installed with Homebrew (`brew install pnpm`) or the standalone installer. Node 26
  does not ship Corepack.
- A container engine with Compose support, either:
  - Docker Desktop / Docker Engine with Compose v2 (`docker compose`), or
  - Podman with a compose provider (`podman compose`), which is what this maintainer's machine
    currently has.
- `cp .env.example .env`.

## V1. Reproducible install (US3, FR-001–FR-003, SC-005)

```bash
pnpm install --frozen-lockfile        # succeeds, no lockfile diff
git status --porcelain                # empty
test ! -f package-lock.json           # npm lockfile gone
npm install                           # MUST fail: wrong package manager   [VERIFY R4]
pnpm ls @nestjs/core @nestjs/common @nestjs/platform-express @nestjs/testing --depth 0
                                      # all four show the same exact 11.x version
```

## V2. Strictness (US2, FR-004–FR-007, SC-004)

```bash
pnpm typecheck && pnpm lint && pnpm format:check   # all pass, zero warnings
```

Negative check (do not commit):

```bash
echo 'export const x: any = 1;' > src/tmp-any.ts
pnpm lint        # fails: @typescript-eslint/no-explicit-any (error)
echo 'export default 1;' > src/tmp-any.ts
pnpm lint        # fails: no-restricted-syntax (default export)
rm src/tmp-any.ts
```

## V3. Architecture boundaries (US4, FR-017–FR-019, SC-006)

```bash
pnpm arch:check                       # passes on the clean tree
pnpm test -- test/architecture        # fixture tests: each rule is reported by name
```

Manual negative check: add `import '@nestjs/common';` to any file under
`src/contexts/platform/domain/`. `pnpm arch:check` must fail with `domain-is-pure`, naming the
file and module.

## V4. Coverage gate (FR-011, edge case "empty layer")

```bash
pnpm test:cov    # passes; the empty domain layers do not cause "coverage data not found"
```

## V5. Local environment (US5, FR-021–FR-025, SC-007)

```bash
pnpm db:up                            # compose up -d --wait mongo
pnpm db:status                        # rs.status().myState == 1 (PRIMARY)
pnpm start:dev
curl -s localhost:3000/health/live    # {"status":"ok",...}           200
curl -s localhost:3000/health/ready   # {"status":"ok",...database up} 200
pnpm db:stop
curl -s -o /dev/null -w '%{http_code}' localhost:3000/health/ready   # 503
curl -s -o /dev/null -w '%{http_code}' localhost:3000/health/live    # 200 (no restart loop)
pnpm db:up && pnpm db:status          # restart is idempotent, data volume persists
pnpm db:reset                         # removes containers and volume
```

Transaction proof: the e2e suite contains a test that commits a multi-document transaction
against the compose database. A standalone (non-replica-set) node would reject it.

Podman: replace `pnpm db:*` with the equivalent `podman compose` commands if the scripts
detect no Docker. **[VERIFY R11]**: `podman compose up --wait` honors healthchecks.

## V6. Config fail-fast (FR-024, Constitution V)

```bash
MONGODB_URI= pnpm start      # exits 1; log names MONGODB_URI; never prints a value
```

## V7. Vulnerability gate (FR-016)

```bash
pnpm audit:check             # passes with an empty exceptions file
```

Negative check: add an exception with `expiresAt` in the past. `pnpm audit:check` must fail
before calling `pnpm audit`.

## V8. CI and branch protection (US1, FR-009–FR-014, SC-001, SC-003)

1. Push the branch and open the PR. All 7 `gate-*` checks must appear and pass in ≤ 10 min.
2. Run `scripts/apply-branch-protection.sh`. Then
   `gh api repos/:owner/:repo/branches/main/protection --jq '.required_status_checks.contexts'`
   must list the 7 gate ids.
3. Push a commit with a failing unit test. Only `gate-5-unit-coverage` fails, and the merge is
   blocked. Revert it.

## V9. Newcomer path (SC-002)

On a clean clone, follow the README only. Timing should be < 10 min from `git clone` to
`pnpm verify` green and `/health/ready` returning 200.
