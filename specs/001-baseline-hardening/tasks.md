---

description: "Task list for feature 001: Project Baseline Hardening"
---

# Tasks: Project Baseline Hardening

**Input**: Design documents from `/specs/001-baseline-hardening/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: REQUIRED. Constitution III (Test-First, NON-NEGOTIABLE) applies. Every test task
MUST be written and observed failing before its implementation task.

**Organization**: Tasks are grouped by user story. **Execution order differs from priority
order**: US1 (CI, P1) is the integration story that wires every gate into the pipeline, so it
runs last. The order is US2 → US3 → US4 → US5 → US1. Each story phase still ends at an
independently testable checkpoint.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US5 from spec.md)

## Path Conventions

Single NestJS service at the repository root: `src/`, `test/`, `scripts/`, `.github/`. See
plan.md § Project Structure.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Move the toolchain to pnpm and to the versions decided in research.md, so every
later task runs on the final toolchain.

- [X] T001 Verify that pnpm 12.x is installed locally (`pnpm --version`; install with `brew install pnpm` if missing, per research.md R4), then run `pnpm import` to generate `pnpm-lock.yaml` from the existing `package-lock.json`
- [X] T002 Delete `package-lock.json` and add `package-lock.json` and `yarn.lock` to `.gitignore`
- [X] T003 Add `"packageManager": "pnpm@12.23.0"` to `package.json`, and create `pnpm-workspace.yaml` containing only the allowed dependency build scripts needed for install to succeed (research.md R4; record the exact pnpm 12 key name used, resolving the R4 [VERIFY])
- [X] T004 Pin exact versions in `package.json` (no `^`/`~`): `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing` = `11.2.12`; `@nestjs/cli` = `11.0.24`; `@nestjs/schematics` = latest 11.x; `typescript` = `6.0.3`. Before pinning, run `npm view @nestjs/core@11 version` and use that value if it is newer than 11.2.12 (spec FR-008), updating research.md R5 accordingly. Then run `pnpm install` and commit the lockfile (research.md R1, R5)
- [X] T005 Remove `baseUrl` from `tsconfig.json` (deprecated in TS 6.0, research.md R1) and confirm `pnpm build` still succeeds on the untouched scaffold
- [X] T006 Add runtime dependencies at exact versions: `@nestjs/terminus@11.1.1`, `mongodb@7.9.1`, `zod@4.6.7`; and dev dependency `dependency-cruiser@18.9.0` (`only-allow` is not a dependency; it runs via `npx -y only-allow@1.2.2`, see T024) (plan.md Technical Context) in `package.json`
- [X] T007 Replace the README install/run instructions that say `npm` with `pnpm` equivalents in `README.md` (interim edit; the full rewrite is T062)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Test infrastructure, script names and the source skeleton that every story uses.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T008 Move the inline `jest` block out of `package.json` into a typed `jest.config.ts` with a `unit` project matching `src/**/*.spec.ts` and `test/{meta,architecture,contract}/**/*.spec.ts`, using ts-jest (research.md R8). Set `collectCoverageFrom` to `src/**/*.ts` excluding `src/main.ts`, `**/*.module.ts`, `**/*.tokens.ts`, `**/ports/**` and `**/*.spec.ts`. Keep `ts-node` as an exact-pinned dev dependency so Jest can load `jest.config.ts`; if it fails on TS 6, use the `@jest-config-loader esbuild-register` docblock or a `jest.config.mjs` with JSDoc types instead, and record the choice in research.md R8. Keep a plain global threshold of 80 for now (dynamic layer thresholds come in T019)
- [X] T009 [P] Create `test/e2e/jest-e2e.config.ts` (testRegex `.e2e-spec.ts$`, `maxWorkers: 1`, rootDir repo) and delete `test/jest-e2e.json`
- [X] T010 Define the canonical scripts in `package.json`. The names are fixed by contracts/ci-gates.md (data-model.md Quality Gate.localCommand): `typecheck` (`tsc --noEmit -p tsconfig.json`; final two-project form defined in T018), `lint` (`eslint . --max-warnings 0`), `lint:fix`, `format`, `format:check` (`prettier --check .`), `test`, `test:cov`, `test:e2e`, `arch:check`, `audit:check`, `db:up`, `db:stop`, `db:status`, `db:reset`, `verify`. Scripts whose tooling does not exist yet MUST fail loudly with `echo "not implemented: <task id>" && exit 1`, never pass silently. Also create `.prettierignore` excluding `.specify/`, `.claude/`, `specs/`, `pnpm-lock.yaml`, `dist/`, `coverage/` and `test/architecture/fixtures/`
- [X] T011 Create the layer skeleton with `.gitkeep` files: `src/shared/domain/`, `src/contexts/platform/domain/`, `src/contexts/platform/application/ports/`, `src/contexts/platform/infrastructure/`, `src/contexts/platform/interface/http/` (plan.md § Project Structure)
- [X] T012 [P] Write a failing unit test for the env schema in `src/shared/infrastructure/config/env.schema.spec.ts`. Cover defaults and bounds for data-model.md AppConfig.nodeEnv, AppConfig.port, AppConfig.mongodbUri and AppConfig.healthDbTimeoutMs; that `mongodbUri` is required; and that error output contains key names but never the provided values (contracts/configuration.md)
- [X] T013 Implement the Zod schema and a `loadConfig(env): AppConfig` function in `src/shared/infrastructure/config/env.schema.ts`, satisfying data-model.md AppConfig.nodeEnv, AppConfig.port, AppConfig.mongodbUri and AppConfig.healthDbTimeoutMs. The returned object is `Object.freeze`d. On failure, throw a typed `ConfigValidationError` listing key names and reasons only
- [X] T014 Create the DI token `APP_CONFIG` in `src/shared/infrastructure/config/config.tokens.ts` and a global `ConfigModule` providing the frozen `AppConfig` in `src/shared/infrastructure/config/config.module.ts`
- [X] T015 [P] Create `.env.example` listing every variable from contracts/configuration.md with its default, and add `.env` to `.gitignore`
- [X] T016 Update `src/main.ts`: load config via `loadConfig(process.env)`; on `ConfigValidationError`, log the key names and exit with code 1. Use `new ConsoleLogger({ json: true })` as the app logger and call `app.enableShutdownHooks()`. Update the `start`/`start:dev`/`start:prod` scripts to pass `--env-file-if-exists=.env` to Node (research.md R10)

**Checkpoint**: `pnpm test` runs the config tests green; layer folders exist; every gate script
name exists.

---

## Phase 3: User Story 2 — The compiler and linter reject unsafe code (Priority: P1)

**Goal**: Strict type-checking and type-aware lint that reject `any`, unsafe calls and default
exports, with zero warnings on the repository.

**Independent Test**: quickstart.md V2. `pnpm typecheck && pnpm lint && pnpm format:check`
pass; adding `export const x: any = 1` or `export default 1` makes `pnpm lint` fail.

### Tests for User Story 2

- [X] T017 [P] [US2] Write a failing lint-rule test in `test/meta/lint-rules.spec.ts`. It uses ESLint's Node API (`new ESLint({ overrideConfigFile: 'eslint.config.mjs' })`) with `lintText` on three in-memory snippets (an explicit `any`, an unsafe member access on `any`, and a default export) and asserts each yields an **error** with the expected rule id

### Implementation for User Story 2

- [X] T018 [US2] Set strict compiler flags in `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`. Remove the explicit `false` overrides of `noImplicitAny` and `strictBindCallApply`. Include `src` and `test` in the type-check scope, and keep `tsconfig.build.json` limited to `src`. Create `tsconfig.scripts.json` extending `tsconfig.json` for `scripts/**` with `erasableSyntaxOnly: true`, `allowImportingTsExtensions: true` and `noEmit: true` (required by Node native type stripping), and make `pnpm typecheck` run both projects plus `tsc --noEmit -p tsconfig.eslint.json` (created in T020), so `jest.config.ts` and `test/e2e/jest-e2e.config.ts` are type-checked by gate 2 (research.md R2)
- [X] T019 [US2] Implement dynamic coverage thresholds in `jest.config.ts`: global 80 for lines/branches/functions/statements, and 90 lines/branches for `./src/contexts/*/domain/**`, `./src/contexts/*/application/**` and `./src/shared/domain/**`, **added only when the glob matches at least one non-spec `.ts` file** (research.md R7). Cover the helper with a unit test in `test/meta/coverage-thresholds.spec.ts`, written first
- [X] T020 [US2] Rewrite `eslint.config.mjs`:
  - Use `tseslint.configs.strictTypeChecked` + `stylisticTypeChecked`.
  - Set `no-explicit-any` and every `no-unsafe-*` rule to `error`.
  - Ban default exports with `no-restricted-syntax` (`ExportDefaultDeclaration`, and default re-exports via `ExportSpecifier`), with an override for `**/*.config.{ts,mjs,cjs}` and `.dependency-cruiser.cjs`.
  - Ignore `dist/`, `coverage/` and `test/architecture/fixtures/`.
  - Configure typed linting with a dedicated `tsconfig.eslint.json` (extends `tsconfig.json`, `noEmit`, includes `src`, `test`, `scripts` and `**/*.config.ts`) set as `parserOptions.project`, so `scripts/*.ts`, `jest.config.ts` and `test/e2e/jest-e2e.config.ts` are not reported as "not found in any project".
  - Apply `tseslint.configs.disableTypeChecked` to `**/*.{js,cjs,mjs}` (e.g. `.dependency-cruiser.cjs`, `eslint.config.mjs`), which are not part of any TypeScript project.
  - Remove the old `'warn'` overrides (research.md R3).
- [X] T021 [US2] Fix every type error and lint violation in the existing code (`src/**`, `test/**`, `jest.config.ts`) until `pnpm typecheck`, `pnpm lint` and `pnpm format:check` report zero errors and zero warnings. No `eslint-disable` and no `@ts-expect-error` without a linked justification comment

**Checkpoint**: quickstart.md V2 passes. T017 and T019 tests are green.

---

## Phase 4: User Story 3 — One reproducible package manager and dependency set (Priority: P2)

**Goal**: pnpm is the only accepted package manager, installs are frozen and reproducible, and
runtime NestJS packages share one exact version.

**Independent Test**: quickstart.md V1. A frozen install produces no diff, `npm install` is
rejected, and the four `@nestjs/*` runtime packages resolve to the same exact 11.x version.

### Tests for User Story 3

- [X] T022 [P] [US3] Write a failing meta test in `test/meta/nest-versions.spec.ts`. It reads `package.json` and asserts that `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` and `@nestjs/testing` are declared with an identical exact semver (no range operator) whose major is 11. It also reads each package's installed `package.json` via `require.resolve` and asserts the installed versions equal the declared one (research.md R5)
- [X] T023 [P] [US3] Write a failing meta test in `test/meta/package-manager.spec.ts`. It asserts `package.json#packageManager` starts with `pnpm@12.`; `devEngines.packageManager.name === 'pnpm'` with `onFail: 'error'`; `scripts.preinstall` is `node scripts/only-pnpm.cjs` (see ADR 0004); and `package-lock.json` and `yarn.lock` do not exist at the repository root

### Implementation for User Story 3

- [X] T024 [US3] Add `"devEngines": { "packageManager": { "name": "pnpm", "onFail": "error" } }` and `"preinstall": "node scripts/only-pnpm.cjs"` to `package.json` (research.md R4; the planned `npx -y only-allow` breaks pnpm installs, see ADR 0004)
- [X] T025 [US3] Resolve research.md R4 [VERIFY] manually. In a temporary clone, run `npm install` and confirm it fails with a message naming pnpm; run `pnpm install --frozen-lockfile` and confirm `git status --porcelain` is empty. Record the observed npm/pnpm versions and outcome in `docs/adr/0004-package-manager-enforcement.md`
- [X] T026 [US3] Make T022 and T023 pass. If needed, re-run `pnpm install` so that the lockfile reflects the exact pins, and commit `pnpm-lock.yaml`

**Checkpoint**: quickstart.md V1 passes. T022 and T023 are green.

---

## Phase 5: User Story 4 — Architecture boundaries are enforced by a machine (Priority: P2)

**Goal**: dependency-cruiser rejects forbidden imports between layers and bounded contexts,
naming the rule, the source file and the target module.

**Independent Test**: quickstart.md V3. `pnpm arch:check` passes on the clean tree, and each
fixture triggers exactly its rule.

### Tests for User Story 4

- [X] T027 [P] [US4] Create violating fixtures under `test/architecture/fixtures/`, one folder per rule in data-model.md Layer Rule (rule names `domain-is-pure`, `application-no-infrastructure`, `no-cross-context-infrastructure`, `shared-domain-is-pure`, `no-circular`). Each folder mirrors the `src/contexts/<ctx>/<layer>/` shape (e.g. `fixtures/domain-is-pure/src/contexts/demo/domain/bad.ts` importing `@nestjs/common`)
- [X] T028 [US4] Write a failing test in `test/architecture/boundaries.spec.ts`. For each fixture folder, it runs dependency-cruiser's `cruise()` API with the project config against that folder and asserts that exactly one violation is reported, with `rule.name` equal to the folder name. It also asserts that the real `src/` tree yields zero violations (SC-006, FR-019)

### Implementation for User Story 4

- [X] T029 [US4] Create `.dependency-cruiser.cjs` with the five forbidden rules of data-model.md Layer Rule, named exactly `domain-is-pure`, `application-no-infrastructure`, `no-cross-context-infrastructure`, `shared-domain-is-pure` and `no-circular` (path regexes with `$1` back-references for "same context"). Set `options.exclude` to `test/architecture/fixtures`, use `tsConfig: { fileName: 'tsconfig.json' }`, and set the reporter to `err-long` (research.md R6)
- [X] T030 [US4] Replace the `arch:check` placeholder script in `package.json` with `depcruise src --config .dependency-cruiser.cjs --output-type err-long`, and make T028 pass
- [X] T031 [P] [US4] Write `docs/adr/0002-dependency-cruiser.md` (decision, alternatives and consequences, from research.md R6)

**Checkpoint**: quickstart.md V3 passes. T028 is green.

---

## Phase 6: User Story 5 — Local environment with a production-like database (Priority: P3)

**Goal**: One command starts MongoDB 8.0 as an initialized single-node replica set. The service
exposes `/health/live` and `/health/ready` per contracts/health-api.yaml, replacing the
"Hello World" scaffold.

**Independent Test**: quickstart.md V5 and V6. `pnpm db:up`, then `/health/ready` returns 200.
Stopping the DB makes readiness return 503 while liveness stays 200. Restarting is
idempotent.

### Tests for User Story 5

- [X] T032 [P] [US5] Create the shared port contract suite in `test/contract/database-probe.contract.ts`. Export `describeDatabaseProbeContract(name, factory)` asserting the closed result shapes of data-model.md ProbeResult.status, ProbeResult.latencyMs and ProbeResult.reason: `up` has `latencyMs ≥ 0` and no `reason`; `down` has a `reason` in the enum and no raw error text
- [X] T033 [P] [US5] Write a failing unit test in `src/contexts/platform/application/check-readiness.use-case.spec.ts`, using an in-memory fake `DatabaseProbePort`. It returns `ready` when the probe is `up` and `not-ready` with the probe's `reason` when `down` (data-model.md Health Report readiness state transitions). The same file runs `describeDatabaseProbeContract` against the fake
- [X] T034 [P] [US5] Write a failing unit test in `src/contexts/platform/interface/http/database.health-indicator.spec.ts`. It asserts that the indicator maps ProbeResult `up` to a Terminus `up` entry including `latencyMs`, and `down` to a `HealthCheckError` / down entry with only `reason` (data-model.md ProbeResult.reason; contracts/health-api.yaml DependencyStatus)
- [X] T035 [P] [US5] Write a failing unit test in `src/contexts/platform/interface/http/health.controller.spec.ts`. `GET /health/live` returns `status: ok` with empty `info`/`error`/`details` and calls no probe; `GET /health/ready` delegates to the readiness check (contracts/health-api.yaml LivenessReport, ReadinessReport)
- [X] T036 [P] [US5] Write a failing e2e test in `test/e2e/health.e2e-spec.ts` that boots `AppModule` against `MONGODB_URI`. It validates both endpoint responses against the schemas in `contracts/health-api.yaml` (validate with `ajv`, exact-pinned dev dependency, against the component schemas loaded from `contracts/health-api.yaml`) and checks the HTTP codes. It also covers a 503 case by overriding the probe provider with an unreachable URI and `healthDbTimeoutMs` = 100 (data-model.md AppConfig.healthDbTimeoutMs)
- [X] T037 [P] [US5] Write a failing e2e test in `test/e2e/replica-set.e2e-spec.ts`. Using the `mongodb` driver and `MONGODB_URI`, it starts a session, writes to two collections inside `withTransaction`, commits, asserts both documents exist, then drops the test database (FR-022, SC-007)
- [X] T038 [P] [US5] Write a failing e2e test in `test/e2e/mongo-database-probe.e2e-spec.ts` that runs `describeDatabaseProbeContract` against the real `MongoDatabaseProbe` adapter, both connected (expect `up`) and pointed at an unused port (expect `down`/`unreachable` within the timeout). Also write a failing unit test in `src/contexts/platform/infrastructure/mongo-database-probe.adapter.spec.ts` with a fake `MongoClient` that throws a timeout error and a generic error, asserting the mapping to data-model.md ProbeResult.reason `timeout` and `error` (constitution III: adapter error paths)

### Implementation for User Story 5

- [X] T039 [US5] Create `compose.yaml` per research.md R11:
  - Service `mongo`, image `mongo:8.0.38`, command `["--replSet","rs0","--bind_ip_all"]`.
  - Port `127.0.0.1:${MONGO_PORT:-27017}:27017`, named volume `mongo-data:/data/db`.
  - Healthcheck: run `mongosh --quiet --eval` that calls `rs.status()`; on error, call `rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})`; exit 0 only when `db.hello().isWritablePrimary`. Interval 2s, retries 30, start_period 5s.
  - Service `app` (no profile, so a plain `compose up` starts mongo + app; constitution Stack › Containerization), built from `Dockerfile`, `depends_on: { mongo: { condition: service_healthy } }`, with `MONGODB_URI=mongodb://mongo:27017/wallet?directConnection=true`, port `127.0.0.1:${PORT:-3000}:3000`, and a healthcheck using Node (the slim image has no `curl`): `node -e "fetch('http://localhost:3000/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"`, interval 3s, retries 20, start_period 5s, so `compose up --wait` returns only when the app is ready (gate 6).
- [X] T040 [US5] Implement the `db:*` scripts in `package.json` (`db:up` = `compose up -d --wait mongo`, `db:stop` = `compose stop mongo`, `db:status` = `compose exec mongo mongosh --quiet --eval "rs.status().myState"`, `db:reset` = `compose down -v`). Detect the engine with `scripts/compose.sh`, which uses `docker compose` when available and falls back to `podman compose`
- [X] T041 [US5] Resolve research.md R11 [VERIFY] manually on this machine with Podman: run `pnpm db:up` 10 times from cold (`db:reset` between runs). Record whether `--wait` honors the healthcheck and how many runs came up healthy on the first attempt (SC-007). If `--wait` is unsupported, make `scripts/compose.sh` poll the health status, and document the result in `docs/adr/0005-local-container-runtime.md`
- [X] T042 [US5] Create the port in `src/contexts/platform/application/ports/database-probe.port.ts`: `DatabaseProbePort` interface with `ping(): Promise<ProbeResult>`, the `ProbeResult` discriminated union per data-model.md ProbeResult.status, ProbeResult.latencyMs and ProbeResult.reason, and the DI token `DATABASE_PROBE` as a plain `Symbol` (no Nest import)
- [X] T043 [US5] Implement `CheckReadinessUseCase` in `src/contexts/platform/application/check-readiness.use-case.ts`, depending only on `DatabaseProbePort`, until T033 passes. It MUST NOT import `@nestjs/*` or use any decorator (data-model.md Layer Rule `application-no-infrastructure`); it is a plain class taking `DatabaseProbePort` in its constructor
- [X] T044 [US5] Implement `MongoDatabaseProbe` in `src/contexts/platform/infrastructure/mongo-database-probe.adapter.ts`:
  - Use a lazily-connected `MongoClient` from `AppConfig.mongodbUri`, with `serverSelectionTimeoutMS` = data-model.md AppConfig.healthDbTimeoutMs.
  - Run `db.admin().command({ ping: 1 })`, measuring `latencyMs` with `performance.now()`.
  - Map timeouts to `timeout`, server-selection failures to `unreachable`, and anything else to `error` (data-model.md ProbeResult.reason).
  - Log the raw error with the JSON logger and redact the URI.
  - Close the client in `onModuleDestroy`.
- [X] T045 [US5] Implement `DatabaseHealthIndicator` in `src/contexts/platform/interface/http/database.health-indicator.ts`, using Terminus' `HealthIndicatorService` and calling `CheckReadinessUseCase`, until T034 passes
- [X] T046 [US5] Implement `HealthController` in `src/contexts/platform/interface/http/health.controller.ts`, with `@Get('health/live')` returning an empty Terminus check and `@Get('health/ready')` running `DatabaseHealthIndicator`, until T035 passes (contracts/health-api.yaml). Status mapping per data-model.md Health Report.status: `/health/live` → `ok`/200 always; `/health/ready` → `ok`/200 or `error`/503
- [X] T047 [US5] Create `PlatformModule` in `src/contexts/platform/platform.module.ts`, importing `TerminusModule` and binding `DATABASE_PROBE` → `MongoDatabaseProbe`, as a composition root only. Register the use case with `{ provide: CheckReadinessUseCase, useFactory: (probe) => new CheckReadinessUseCase(probe), inject: [DATABASE_PROBE] }`. Wire `ConfigModule` + `PlatformModule` into `src/app.module.ts`
- [X] T048 [US5] Delete the scaffold files `src/app.controller.ts`, `src/app.service.ts`, `src/app.controller.spec.ts` and `test/app.e2e-spec.ts`. Confirm that `pnpm arch:check`, `pnpm typecheck` and `pnpm lint` still pass
- [X] T049 [US5] Make T036, T037 and T038 pass with `pnpm db:up && pnpm test:e2e`
- [X] T050 [P] [US5] Create a multi-stage `Dockerfile` (`ARG NODE_VERSION` whose default equals `.nvmrc`, passed by `scripts/compose.sh` and CI; builder: `node:${NODE_VERSION}-slim`, install pnpm with `npm i -g pnpm@12.23.0` before copying `package.json` (Node 26 has no Corepack, research.md R4), then `pnpm install --frozen-lockfile`, build, then `pnpm prune --prod --ignore-scripts` (single-package repo; `pnpm deploy` targets multi-package workspaces); runtime: `node:${NODE_VERSION}-slim`, non-root user, copy only `dist/` and the production `node_modules` from the builder (no pnpm in the runtime image), `CMD ["node","dist/main.js"]`) and a `.dockerignore` excluding `node_modules`, `dist`, `coverage`, `.env` and `.git`. Add `test/meta/node-version.spec.ts` asserting that the Dockerfile default `NODE_VERSION` equals `.nvmrc` (spec FR-012). Then verify `compose up --wait` serves `/health/ready` 200
- [X] T051 [P] [US5] Write `docs/adr/0003-mongodb-probe-without-orm.md` (research.md R9, plan.md Complexity Tracking #2, with its re-evaluation trigger)

**Checkpoint**: quickstart.md V5 and V6 pass. All US5 tests are green.

---

## Phase 7: User Story 1 — Every change is verified automatically before it reaches `main` (Priority: P1)

**Goal**: A GitHub Actions workflow runs the seven gates as separately reported checks, and
branch protection requires all of them.

**Independent Test**: quickstart.md V8. On the PR, all seven `gate-*` checks pass in ≤ 10 min;
a deliberately failing unit test makes only `gate-5-unit-coverage` fail and blocks the merge.

### Tests for User Story 1

- [X] T052 [P] [US1] Write a failing test in `test/meta/audit-exceptions.spec.ts` for the validator exported from `scripts/check-audit-exceptions.ts`. Cover data-model.md AuditExceptionFile.version, AuditException.id (GHSA regex), AuditException.severity, AuditException.reason (≥ 20 chars), AuditException.owner, AuditException.createdAt, AuditException.expiresAt (> createdAt, ≤ +90 days, expired → failure) and AuditException.issue (optional URL); rejection of duplicate ids; and acceptance of an empty list
- [X] T053 [P] [US1] Write a failing test in `test/meta/ci-workflow.spec.ts`. It parses `.github/workflows/ci.yml` (with the `yaml` package added as an exact-pinned dev dependency) and asserts:
  - The seven job names equal data-model.md Quality Gate.id for gates 1–7 (contracts/ci-gates.md).
  - Every gate except gate 1 lists `gate-1-install` in `needs` (data-model.md Quality Gate.needs).
  - Every `uses:` is pinned to a 40-char SHA.
  - `permissions` is `contents: read`.
  - The triggers match contracts/ci-gates.md.
  - `scripts/apply-branch-protection.sh` lists the same seven ids.

### Implementation for User Story 1

- [X] T054 [US1] Implement `scripts/check-audit-exceptions.ts` (Zod schema implementing data-model.md AuditException.id, AuditException.severity, AuditException.reason, AuditException.owner, AuditException.createdAt, AuditException.expiresAt and AuditException.issue, plus AuditExceptionFile.version; run directly with Node's native type stripping). It fails on expired, malformed or duplicate entries, then writes the active GHSA ids into the pnpm 12 audit ignore setting in `pnpm-workspace.yaml`. Resolve the research.md R13 [VERIFY] for the exact key name. Make T052 pass
- [X] T055 [US1] Create `security/audit-exceptions.json` as `{ "version": 1, "exceptions": [] }` (data-model.md AuditExceptionFile.version), and implement the `audit:check` script = `node scripts/check-audit-exceptions.ts && pnpm audit --audit-level high`. Run it locally and fix or except any current finding
- [X] T056 [US1] Implement the `verify` script in `package.json` as `pnpm typecheck && pnpm lint && pnpm format:check && pnpm arch:check && pnpm test:cov && pnpm audit:check` (contracts/ci-gates.md aggregate command)
- [X] T057 [US1] Create `.github/workflows/ci.yml` per contracts/ci-gates.md and research.md R12:
  - Triggers: `pull_request` → `main`, `push` with `branches-ignore: [main]`, `workflow_dispatch`.
  - `permissions: contents: read`; `concurrency` `ci-${{ github.ref }}` with cancel-in-progress.
  - Seven jobs named exactly as data-model.md Quality Gate.id, declared in data-model.md Quality Gate.order 1–7, with dependencies per data-model.md Quality Gate.needs, and all blocking per data-model.md Quality Gate.blocking (no `continue-on-error`), each with `timeout-minutes: 10`.
  - Shared steps: checkout, `pnpm/action-setup`, `setup-node` (`node-version-file: .nvmrc`, `cache: pnpm`), `pnpm install --frozen-lockfile`.
  - Gate 1 additionally fails if `package-lock.json` or `yarn.lock` exists.
  - Gate 6 runs `docker compose up -d --wait` (mongo + app, building the image from `Dockerfile`), asserts `curl -fsS localhost:3000/health/ready` returns 200 from the container, then runs `pnpm test:e2e` with `MONGODB_URI`, then `docker compose down -v` under `if: always()`. This verifies constitution Stack › Containerization on every PR.
  - Pin every action to its full commit SHA, with a version comment (`actions/checkout` v7.0.1, `actions/setup-node` v7.1.0, `pnpm/action-setup` v6.1.1); resolve the SHAs with `gh api repos/<owner>/<repo>/git/ref/tags/<tag>`.
  - Make T053 pass.
- [X] T058 [US1] Create the idempotent `scripts/apply-branch-protection.sh` (`set -euo pipefail`). It runs `gh api -X PUT repos/{owner}/{repo}/branches/main/protection` and keeps every current setting (PR required with 0 approvals, `dismiss_stale_reviews`, `enforce_admins`, linear history, conversation resolution, no force pushes, no deletions) while adding `required_status_checks: { strict: true, contexts: [seven gate ids] }` (research.md R14)
- [X] T059 [US1] Push the branch, open the PR to `main` and confirm that all seven checks appear and pass within 10 minutes (SC-003). The PR description MUST list the touched principles (I, III, V, VI, VII, VIII, Stack, Workflow) per constitution Governance › Compliance review, and link spec.md and plan.md. Then run `scripts/apply-branch-protection.sh` and verify with `gh api .../protection --jq '.required_status_checks.contexts'` (quickstart.md V8 steps 1–2)
- [X] T060 [US1] Negative check, per quickstart.md V8 step 3: push a commit with a failing unit test, confirm that only `gate-5-unit-coverage` fails and the PR is blocked, then revert the commit
- [X] T061 [P] [US1] Write `docs/adr/0001-typescript-6.md` (research.md R1: why not TS 7, and the upgrade trigger: ts-jest and typescript-eslint peer ranges)

**Checkpoint**: quickstart.md V8 passes. Branch protection requires seven checks.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T062 Rewrite `README.md` (FR-026): project purpose, prerequisites (Node via `.nvmrc`, pnpm 12, Docker or Podman), setup (`cp .env.example .env`, `pnpm install`, `pnpm db:up`), every gate command from contracts/ci-gates.md, the health endpoints, and links to `.specify/memory/constitution.md` and `docs/adr/`. Remove all NestJS boilerplate
- [X] T063 [P] Add an ADR index in `docs/adr/README.md` listing ADRs 0001–0005
- [X] T064 Run quickstart.md V1–V7 and V9 end to end on a fresh clone and time V9 against SC-002 (< 10 min). Fix any gaps
- [X] T065 Confirm `pnpm verify` is green and that `.specify/memory/constitution.md` needs no amendment. If an implementation finding contradicts it (e.g. a pnpm 12 limitation), stop and run `/speckit-constitution` before merging

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → **Foundational (Phase 2)** → user story phases → **Polish (Phase 8)**.
- **US2 (Phase 3)** depends on Phase 2. Strict settings must land before new code, so that no
  new code is written loosely.
- **US3 (Phase 4)** depends on Phase 1 only (it could run in parallel with US2; they touch
  different files except `package.json`, so serialize the edits to that file).
- **US4 (Phase 5)** depends on Phase 2 (skeleton, T011) and US2 (the fixtures must type-check
  and lint).
- **US5 (Phase 6)** depends on Phase 2 (config) and US4 (new files must pass `arch:check`).
- **US1 (Phase 7)** depends on all other stories: every gate's local command must exist and pass
  before the pipeline runs it.

### User Story Dependencies (why P1 US1 runs last)

US1's acceptance criterion is "all seven gates pass in CI", and each gate is delivered by
another story: gate 1 by US3, gates 2–3 by US2, gate 4 by US4, gate 6 by US5, and gates 5 and 7
by Phase 2 and US1. Building the workflow first would mean shipping placeholder gates, which
contradicts T010's "never pass silently" rule.

### Within Each User Story

- Test tasks are written first and observed failing (Constitution III).
- Port → use case → adapter → interface → module wiring (Constitution I, inside-out).
- Manual [VERIFY] tasks (T025, T041, T054's key check) close research unknowns before the
  dependent automation is considered done.

### Parallel Opportunities

- Phase 1: sequential (most tasks edit `package.json`).
- Phase 2: T009, T012 and T015 in parallel.
- US2: T017 in parallel with T018.
- US3: T022 ∥ T023.
- US4: T027 ∥ T031.
- US5: tests T032–T038 are all [P]; T050 ∥ T051 after T047.
- US1: T052 ∥ T053 ∥ T061.

---

## Parallel Example: User Story 5

```bash
# Write all failing US5 tests together:
Task: "Port contract suite in test/contract/database-probe.contract.ts"
Task: "Readiness use-case test in src/contexts/platform/application/check-readiness.use-case.spec.ts"
Task: "Health indicator test in src/contexts/platform/interface/http/database.health-indicator.spec.ts"
Task: "Health controller test in src/contexts/platform/interface/http/health.controller.spec.ts"
Task: "Health e2e in test/e2e/health.e2e-spec.ts"
Task: "Replica-set transaction e2e in test/e2e/replica-set.e2e-spec.ts"
Task: "Mongo probe contract e2e in test/e2e/mongo-database-probe.e2e-spec.ts"

# After T047, in parallel:
Task: "Multi-stage Dockerfile + .dockerignore"
Task: "ADR 0003 mongodb probe without ORM"
```

---

## Implementation Strategy

### MVP First

The smallest valuable increment is **Phases 1–3 (Setup + Foundational + US2)**: a pnpm
repository with strict types and lint that run locally. It already blocks the most expensive
class of bugs. CI enforcement (US1) completes the P1 value once US3–US5 provide the remaining
gates.

### Incremental Delivery

Commit after each task or logical group (Conventional Commits). All work stays on
`001-baseline-hardening` and merges as one squash PR, because `main` is protected and the
constitution v1.0.1 amendment on this branch must land together with the code that complies with
it.

1. Setup + Foundational → `pnpm test` green.
2. US2 → V2 passes.
3. US3 → V1 passes.
4. US4 → V3 passes.
5. US5 → V5/V6 pass.
6. US1 → V8 passes and branch protection is updated.
7. Polish → V9 timed, README final.

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks.
- Every data-model.md constrained field is cited in at least one implementing task:
  - AppConfig.* → T012, T013, T036, T044.
  - ProbeResult.* → T032, T034, T042, T044.
  - Quality Gate.id, .order, .needs, .blocking → T057 (tests: T053); Quality Gate.localCommand → T010.
  - Layer Rule names → T029 (fixtures: T027).
  - AuditException.id, .severity, .reason, .owner, .createdAt, .expiresAt, .issue → T054 (tests: T052); AuditExceptionFile.version → T054, T055.
  - Health Report.status → T046 (tests: T033, T035).
- Stop at any checkpoint to validate a story independently.
- No `eslint-disable`, `@ts-ignore` or `any` escapes anywhere. If a tool forces one, record it in
  plan.md Complexity Tracking first.

---

## Phase 9: Convergence

- [X] T066 Align plan.md Technical Context, Constitution Check and Project Structure with the implemented toolchain (ESLint 10 instead of 9, `jest.config.mts` loaded by Node type stripping with no `ts-node`, `scripts/only-pnpm.cjs` instead of `only-allow`, `scripts/package.json` ESM scope, `test/support/` and `test/e2e/support/` helpers, `.github/actions/setup/` composite action) so the plan matches the decisions already recorded in research.md R3, R4, R8 and ADR 0004 per plan: technical context (contradicts)
- [X] T067 Either pass `NODE_VERSION` from `.nvmrc` to the Docker build in `scripts/compose.sh` and `.github/workflows/ci.yml`, or amend T050's wording to state that the tested `ARG NODE_VERSION` default in `Dockerfile` is the single source (guarded by `test/meta/node-version.spec.ts`) per FR-012 (partial)
