# Implementation Plan: Project Baseline Hardening

**Branch**: `001-baseline-hardening` | **Date**: 2026-11-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-baseline-hardening/spec.md`

## Summary

This feature makes Constitution v1.0.1 enforceable by automation, before any business code
exists. It has six parts:

- **Package manager and versions**: replace npm with pnpm 12 (lockfile imported, other managers
  rejected), pin every runtime `@nestjs/*` package to exactly 11.2.12, and move to TypeScript 6.0
  (the newest version ts-jest and typescript-eslint support).
- **Strictness**: turn on the strict compiler flags and type-checked lint rules that ban `any`
  and default exports.
- **Architecture check**: add the hexagonal layer skeleton and enforce it with dependency-cruiser
  rules.
- **Health endpoints**: replace the "Hello World" scaffold with liveness and readiness endpoints.
  Readiness calls a `DatabaseProbePort`, implemented by a minimal MongoDB driver adapter.
- **Local database**: run MongoDB 8.0 as a single-node replica set through one compose file that
  works with Docker or Podman.
- **CI**: one GitHub Actions workflow with the seven gates as separately reported, SHA-pinned
  jobs. After the first green run, add them as required checks on `main`.

## Technical Context

**Language/Version**: TypeScript 6.0.x on Node.js 26.x (`.nvmrc`). See research R1.

**Primary Dependencies**:

- Runtime: NestJS 11.2.12 (common, core, platform-express), `@nestjs/terminus` 11.1.1,
  `mongodb` 7.x, `zod` 4.x.
- Development: pnpm 12.23, ESLint 10 + typescript-eslint 8.74 (`strictTypeChecked`; ESLint 9 is
  no longer supported, research R3), Prettier 3, dependency-cruiser 18, Jest 30 + ts-jest 29.4,
  supertest 7, `yaml` (parse the CI workflow and OpenAPI in tests) and `ajv` (validate health
  responses against `contracts/health-api.yaml`). No `ts-node`: on Node 26, Jest loads
  `jest.config.mts` through Node's native type stripping (research R8).

**Storage**: MongoDB 8.0.38, single-node replica set (`rs0`) via `compose.yaml`. No ORM in this
feature; Prisma stays under `TODO(PRISMA_MONGODB_SUPPORT)`.

**Testing**:

- Jest `unit` config (`jest.config.mts`): `src/**/*.spec.ts`, `test/meta`, `test/architecture`,
  `test/contract`. ESLint, dependency-cruiser and the audit script are exercised as child
  processes, because the Jest VM cannot `import()` ESM-only tools.
- Jest `e2e` config (`test/e2e/jest-e2e.config.ts`): `test/e2e`, against a real replica set, run
  with `--experimental-vm-modules` (MongoDB driver 7 loads `os` via dynamic `import()`).
- Coverage thresholds built dynamically (research R7).

**Target Platform**: Linux container (multi-stage `Dockerfile`, compose service `app`)
and GitHub-hosted `ubuntu-latest` runners. Local development on macOS with Podman or Docker.

**Project Type**: Web service (single NestJS application, hexagonal monolith with bounded
contexts).

**Performance Goals**:

- Full CI pipeline ≤ 10 min with warm cache (SC-003).
- Readiness answers within `HEALTH_DB_TIMEOUT_MS` (default 1 s) plus overhead.

**Constraints**:

- Zero type, lint and format warnings.
- No new dependency without a gate justifying it.
- Local MongoDB bound to loopback only.
- CI permissions: `contents: read`.

**Scale/Scope**: About 40 files touched or added. One bounded context (`platform`) with two
endpoints. Seven CI jobs.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (see bottom).*

| Principle | How this plan complies | Status |
|---|---|---|
| **I. Hexagonal & Dependency Rule** | `src/contexts/<ctx>/{domain,application,infrastructure,interface}` + `src/shared/domain`. dependency-cruiser enforces 5 named rules in CI (gate 4). The `platform` module is only a composition root. `DatabaseProbePort` sits in application, the Mongo adapter in infrastructure. | ✅ |
| **II. Exactly-Once Sync** | Not applicable: no movement processing in this feature. | ➖ N/A |
| **III. Test-First** | Red-Green-Refactor is reflected in the task order: health, config, version-pin and boundary-fixture tests are written before the code they test. Coverage gates ≥ 90% domain/application (when present) and ≥ 80% global. E2E against a real replica set. The port contract suite runs against both a fake and the Mongo adapter. | ✅ |
| **IV. Money & Time** | Not applicable: no monetary logic. `ClockPort` is not needed yet; probe latency uses `performance.now()` inside the infrastructure adapter, which is allowed outside domain/application. | ➖ N/A |
| **V. Security** | Zod-validated config with fail-fast boot that never logs values. `.env` gitignored. Vulnerability gate with expiring exceptions. CI least-privilege permissions and SHA-pinned actions. Readiness returns a closed `reason` enum, never raw errors. Local Mongo has no auth → see Complexity Tracking #1. | ✅ (1 justified deviation) |
| **VI. Resilience & Budgets** | The readiness probe has a bounded timeout and liveness has no dependency checks, so a DB outage does not cause a restart loop. No outbound provider clients yet. | ✅ |
| **VII. Observability** | Delivers `/health/live` and `/health/ready`. Turns on Nest's built-in JSON logger (`ConsoleLogger` `json: true`) so logs are structured from day one. Metrics and correlation IDs are deferred to the first sync feature → Complexity Tracking #3. | ✅ (1 justified deferral) |
| **VIII. Type Safety & Clean Code** | This is the core purpose of the feature: strict flags, `any` banned, default exports banned, zero warnings. | ✅ |
| **Stack: pnpm** | Only `pnpm-lock.yaml`; `devEngines` rejects npm, yarn rejects the `packageManager` field, and the offline `scripts/only-pnpm.cjs` preinstall guard covers the rest (ADR 0004). | ✅ |
| **Stack: NestJS 11 latest patch, identical across `@nestjs/*`** | Exact 11.2.12, plus a meta test asserting identical versions. | ✅ |
| **Stack: Prisma as ORM** | The readiness probe uses the `mongodb` driver directly, not Prisma → Complexity Tracking #2. | ⚠️ justified |
| **Stack: MongoDB replica set locally and in CI** | `compose.yaml` used by `pnpm db:up` and by gate 6. | ✅ |
| **Stack: single `docker compose up`** | `compose.yaml` at the root starts mongo + app. `pnpm db:up` targets only `mongo` for local development. | ✅ |
| **Workflow: CI gates, ADRs** | 7 gates per contract. ADRs: `docs/adr/0001-typescript-6.md`, `0002-dependency-cruiser.md`, `0003-mongodb-probe-without-orm.md`, `0004-package-manager-enforcement.md`, `0005-local-container-runtime.md`. | ✅ |

**Initial gate result**: PASS. 3 items are recorded in Complexity Tracking; none are unjustified
violations.

## Project Structure

### Documentation (this feature)

```text
specs/001-baseline-hardening/
├── plan.md              # This file
├── research.md          # Phase 0: R1–R14 decisions
├── data-model.md        # Phase 1: gates, audit exceptions, layer rules, config, probe/health types
├── quickstart.md        # Phase 1: validation scenarios V1–V9
├── contracts/
│   ├── ci-gates.md      # Gate ids = required status checks
│   ├── configuration.md # Environment variables contract
│   └── health-api.yaml  # OpenAPI 3.1 for /health/live and /health/ready
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
.github/workflows/ci.yml                 # 7 gate jobs (contracts/ci-gates.md)
.github/actions/setup/action.yml         # Shared composite setup (pnpm, Node from .nvmrc, cache, install)
.dependency-cruiser.cjs                  # Layer rules (data-model §3)
.env.example                             # Every variable (contracts/configuration.md)
compose.yaml                             # mongo (replica set) + app (NODE_VERSION build arg forwarded)
Dockerfile, .dockerignore                # Multi-stage build for the `app` service (NODE_VERSION from .nvmrc)
eslint.config.mjs                        # ESLint 10, strictTypeChecked, no-any, no default export
jest.config.mts                          # unit config + dynamic coverage thresholds (ESM)
.prettierignore                          # Excludes Spec Kit, agent tooling and fixtures
package.json                             # packageManager, devEngines, exact @nestjs/* pins, scripts
pnpm-lock.yaml                           # replaces package-lock.json
pnpm-workspace.yaml                      # pnpm settings (audit ignore list, allowed builds)
tsconfig.json, tsconfig.build.json       # strict flags; no baseUrl; explicit types and rootDir (TS 6)
tsconfig.eslint.json                     # typed-lint + typecheck scope (src, test, scripts, configs)
tsconfig.scripts.json                    # scripts/ as native ESM (erasableSyntaxOnly)
README.md                                # Rewritten (FR-026)
docs/adr/0001..0005-*.md                 # Decision records
security/audit-exceptions.json           # Empty exceptions list (data-model §2)
scripts/
├── package.json                         # {"type": "module"}: native ESM scope for scripts
├── check-audit-exceptions.ts            # Run with Node's native type stripping
├── only-pnpm.cjs                        # Offline preinstall guard (ADR 0004)
├── compose.sh                           # Docker Compose or Podman; exports NODE_VERSION from .nvmrc
└── apply-branch-protection.sh           # Idempotent gh api call (FR-014)

src/
├── main.ts                              # Bootstrap: load config, JSON logger, shutdown hooks
├── app.module.ts                        # Root composition: ConfigModule + PlatformModule
├── shared/
│   ├── domain/                          # Empty (shared kernel placeholder)
│   └── infrastructure/
│       └── config/
│           ├── env.schema.ts            # Zod schema → AppConfig
│           ├── env.schema.spec.ts
│           ├── config.module.ts         # Global provider of the frozen AppConfig
│           └── config.tokens.ts
└── contexts/
    └── platform/
        ├── domain/                      # Empty
        ├── application/
        │   ├── ports/database-probe.port.ts       # Interface + ProbeResult + DI token
        │   └── check-readiness.use-case.ts (+ .spec.ts)
        ├── infrastructure/
        │   └── mongo-database-probe.adapter.ts    # mongodb driver, { ping: 1 }, timeout
        ├── interface/
        │   └── http/
        │       ├── health.controller.ts (+ .spec.ts)
        │       └── database.health-indicator.ts (+ .spec.ts)
        └── platform.module.ts           # Composition root for this context

test/
├── e2e/
│   ├── jest-e2e.config.ts
│   ├── support/e2e-config.ts            # Shared AppConfig and URIs for e2e
│   ├── health.e2e-spec.ts               # live/ready contract, 503 path
│   ├── mongo-database-probe.e2e-spec.ts # Port contract against the real adapter
│   └── replica-set.e2e-spec.ts          # Multi-document transaction succeeds
├── contract/
│   └── database-probe.contract.ts       # Shared suite: fake + Mongo adapter (adapter run in e2e)
├── architecture/
│   ├── boundaries.spec.ts               # Each fixture triggers exactly its rule
│   └── fixtures/<rule-name>/...         # Excluded from main cruise
├── support/
│   └── coverage-thresholds.ts           # Dynamic per-layer thresholds (research R7)
└── meta/
    ├── nest-versions.spec.ts            # All runtime @nestjs/* identical and exact
    ├── package-manager.spec.ts          # pnpm-only enforcement
    ├── lint-rules.spec.ts               # Lint rules fire as errors (fixtures/lint)
    ├── coverage-thresholds.spec.ts
    ├── node-version.spec.ts             # Dockerfile, compose, CI follow .nvmrc
    ├── audit-exceptions.spec.ts         # Exception file rules via the CLI
    └── ci-workflow.spec.ts              # Gate ids, pins, triggers, protection script
```

Removed: `src/app.controller.ts`, `src/app.service.ts`, `src/app.controller.spec.ts`,
`test/app.e2e-spec.ts`, `test/jest-e2e.json`, `package-lock.json`.

**Structure Decision**: A single NestJS service organized as a hexagonal monolith. Bounded
contexts live under `src/contexts/<ctx>/`, each with the four constitution layers and its own
Nest module as composition root. Cross-cutting infrastructure (config) lives in
`src/shared/infrastructure`; the pure shared kernel goes in `src/shared/domain`. Future contexts
(`ingestion`, `sync`, `reconciliation`) follow the same shape, and the dependency-cruiser rules
apply to them automatically through path regexes.

## Complexity Tracking

| # | Deviation | Why Needed | Simpler / Compliant Alternative Rejected Because | Expiry |
|---|---|---|---|---|
| 1 | Local MongoDB runs **without authentication** | A replica set with auth requires a shared keyfile, which adds secret management to local development | Auth + keyfile adds setup cost and a secret to manage, with no security gain while the port is bound to `127.0.0.1` | Permanent for local only. Production MUST use auth (enforced by the future deployment feature). |
| 2 | Readiness probe uses the **`mongodb` driver directly**, not Prisma | Prisma 7 has no MongoDB support, and Prisma 6 is past end of support (`TODO(PRISMA_MONGODB_SUPPORT)`). A ping needs no ORM | Adding Prisma now would force the ORM-version decision inside an unrelated feature | Re-evaluate in the first persistence feature: replace with a Prisma-backed `DatabaseProbePort` adapter or keep it via ADR 0003. |
| 3 | **Metrics and correlation IDs deferred** (Constitution VII) | No movement flow exists to correlate or measure yet | Wiring a metrics stack now means choosing exporters with no consumer | First sync feature (ingestion) MUST deliver them. |

## Post-Design Constitution Re-check

After writing data-model.md, the contracts and quickstart.md:

- **I**: the probe port lives in application, the adapter in infrastructure, and the controller
  and indicator in interface. data-model §3 rules forbid the reverse. ✅
- **III**: contracts have matching tests: the health OpenAPI ↔ `health.e2e-spec.ts`, the
  configuration contract ↔ `env.schema.spec.ts`, ci-gates ↔ quickstart V8. ✅
- **V**: readiness `reason` is a closed enum (health-api.yaml), config never logs values
  (configuration.md), and audit exceptions expire in ≤ 90 days (data-model §2). ✅
- **Stack**: no new database or ORM beyond what Complexity Tracking #2 justifies. ✅

**Result**: PASS. Open **[VERIFY]** items (to resolve during implementation; see research.md
and quickstart):

- R4: npm `devEngines` enforcement and the pnpm 12 config key names.
- R11: `podman compose --wait` behavior.
- R13: the pnpm 12 audit-ignore key.
