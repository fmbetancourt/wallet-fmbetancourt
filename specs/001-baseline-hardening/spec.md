# Feature Specification: Project Baseline Hardening

**Feature Branch**: `001-baseline-hardening`

**Created**: 2026-11-27

**Status**: Draft

**Input**: User description: "Project baseline hardening: migrate to pnpm (remove package-lock.json), enable TypeScript strict mode, ban `any` in ESLint, pin NestJS to 11.0.16, add GitHub Actions CI with the 7 constitution quality gates, architecture boundary check, and docker compose with MongoDB as a replica set"

> **Scope note**: This is an engineering-enablement feature. Its "users" are the project
> maintainer and future contributors, and its value is making Constitution v1.0.0 enforceable by
> automation instead of by convention. Tool names (pnpm, TypeScript, ESLint, NestJS, GitHub
> Actions, MongoDB) appear in requirements because the user and the constitution mandate them as
> scope constraints; how each one is configured is left to `/speckit-plan`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every change is verified automatically before it reaches `main` (Priority: P1)

As the maintainer, when I open a pull request against `main`, an automated pipeline runs the
seven quality gates defined in the constitution and reports a single pass/fail result per gate.
`main` refuses to merge any pull request whose gates have not all passed.

**Why this priority**: Without this, every other rule in the constitution is advisory. It is
also the prerequisite for adding required status checks to the existing branch protection.

**Independent Test**: Open two pull requests: one clean, one that deliberately violates a gate
(e.g. a failing unit test). The clean one shows all gates green and is mergeable; the other
shows the specific failing gate and is blocked.

**Acceptance Scenarios**:

1. **Given** a pull request with compliant changes, **When** the pipeline runs, **Then** all seven
   gates report success and the pull request is mergeable.
2. **Given** a pull request that breaks any single gate, **When** the pipeline runs, **Then** that
   gate reports failure with an actionable message and the merge button is blocked.
3. **Given** a push directly to a feature branch without a pull request, **When** the pipeline
   runs, **Then** the same gates run so problems surface before the pull request is opened.
4. **Given** the gates are configured as required checks on `main`, **When** a gate is renamed or
   removed in the pipeline, **Then** the maintainer is warned by the pull request being blocked
   (no silent bypass).

---

### User Story 2 - The compiler and linter reject unsafe code (Priority: P1)

As the maintainer, when I write code that uses an untyped value, an implicit `any`, an unchecked
array index or an unsafe call, the type-check and lint gates fail locally and in CI, so financial
logic bugs surface at build time instead of in production.

**Why this priority**: Constitution Principle VIII is non-negotiable in effect for a money-sync
system, and the current repository explicitly disables these protections. Every later feature
builds on top of this baseline; retrofitting strictness later costs more.

**Independent Test**: Add a file containing an explicit `any` and an implicit `any` parameter;
the type-check and lint commands both fail. Remove it; both pass.

**Acceptance Scenarios**:

1. **Given** the repository after this feature, **When** the type-check runs, **Then** it uses the
   strictest compiler settings required by the constitution and reports zero errors on existing
   code.
2. **Given** a source or test file containing an explicit `any`, **When** lint runs, **Then** it
   fails with an error (not a warning).
3. **Given** the existing scaffold code, **When** lint runs, **Then** it reports zero errors and
   zero warnings.

---

### User Story 3 - One reproducible package manager and dependency set (Priority: P2)

As the maintainer, I install dependencies with a single package manager and get a byte-identical
dependency tree on my machine and in CI, with the framework version fixed to the agreed baseline.

**Why this priority**: The repository currently carries a lockfile from a different package
manager than the one mandated, which makes CI results non-reproducible. It is P2 because it is
low-effort but unblocks the frozen-install gate of Story 1.

**Independent Test**: On a clean clone, run the frozen install; it succeeds without modifying
the lockfile, and the installed framework version equals the agreed baseline.

**Acceptance Scenarios**:

1. **Given** a clean clone, **When** dependencies are installed in frozen mode, **Then** the
   install succeeds and no lockfile changes are produced.
2. **Given** the repository, **When** someone tries to install with a non-mandated package
   manager, **Then** the install is rejected with a message pointing to the mandated one.
3. **Given** the repository, **When** the framework packages are inspected, **Then** all of them
   resolve to the same agreed version.

---

### User Story 4 - Architecture boundaries are enforced by a machine (Priority: P2)

As the maintainer, when a file in the domain layer imports framework, ORM or adapter code, or an
application-layer file imports infrastructure, the architecture gate fails and names the
offending import.

**Why this priority**: Constitution Principle I requires automated enforcement. The rules must
exist before the first real domain code is written, otherwise violations accumulate unnoticed.

**Independent Test**: Add a temporary domain file importing a framework package; the boundary
check fails naming both files. Remove it; the check passes.

**Acceptance Scenarios**:

1. **Given** a domain-layer file importing any framework, ORM, HTTP client or infrastructure
   module, **When** the boundary check runs, **Then** it fails and reports the source file, the
   imported module and the violated rule.
2. **Given** an application-layer file importing infrastructure or interface-layer code,
   **When** the boundary check runs, **Then** it fails.
3. **Given** one bounded context importing another context's infrastructure, **When** the
   boundary check runs, **Then** it fails.
4. **Given** the layer directory skeleton with no violations, **When** the check runs, **Then** it
   passes.

---

### User Story 5 - Local environment with a production-like database in one command (Priority: P3)

As the maintainer, I start the service and its database locally with one command, and the
database runs in the transaction-capable topology the ORM requires, so local behavior matches
CI and production.

**Why this priority**: No feature uses persistence yet, but the constitution requires a
transaction-capable topology and the end-to-end gate will need it as soon as the first
persistence feature lands.

**Independent Test**: From a clean machine with only the container runtime installed, run the
single start command; the database reports a healthy, initialized replica set and the service
reports ready.

**Acceptance Scenarios**:

1. **Given** a clean machine with the container runtime, **When** the single start command runs,
   **Then** the database starts as an initialized single-node replica set and reports healthy.
2. **Given** the database was already initialized, **When** the environment is restarted,
   **Then** initialization is skipped and data from the previous run persists.
3. **Given** the environment is running, **When** the service's readiness endpoint is queried,
   **Then** it reports ready only after the database is reachable.
4. **Given** the environment, **When** a multi-document transaction is attempted, **Then** it is
   accepted (proving the replica-set topology).

---

### Edge Cases

- The pinned framework version has a known high or critical vulnerability: the vulnerability
  gate would block every pull request. Resolved by pinning the latest 11.x patch (FR-008); if a
  new advisory appears later, it goes through the expiring allow-list (FR-016).
- The database is down while the service runs: liveness stays healthy (no restart loop), and
  readiness reports not ready until the database recovers.
- Strict compiler settings break the existing scaffold or its tests: the scaffold must be fixed
  within this feature, not exempted.
- The CI runner's runtime version differs from the local version file: CI must read the same
  version source as local development so they cannot drift.
- Coverage gates on layers that contain no code yet: an empty layer must not fail the gate, but
  must start being measured as soon as files appear.
- Container start-up race: the replica-set initialization runs before the database accepts
  connections; initialization must wait and retry rather than fail.
- Port conflicts on the maintainer's machine (database port already in use): configurable via
  environment, with a documented default.
- A contributor commits the old lockfile again: CI must fail.
- Required status-check names in branch protection drifting from pipeline job names, which
  would leave `main` either unprotected or permanently blocked.

## Requirements *(mandatory)*

### Functional Requirements

**Package management**

- **FR-001**: The repository MUST use pnpm as the only package manager. The npm lockfile MUST be
  removed and a pnpm lockfile committed in its place.
- **FR-002**: The repository MUST declare the required package manager and its version, and MUST
  reject installs attempted with any other package manager.
- **FR-003**: Documentation and scripts MUST refer only to the mandated package manager.

**Type safety and linting**

- **FR-004**: The type-checker MUST run with full strict mode enabled, plus unchecked
  indexed-access protection and exact optional property types (Constitution VIII). No strictness
  flag may be explicitly disabled.
- **FR-005**: Lint MUST treat explicit `any` as an error, and MUST treat unsafe use of
  untyped values (assignment, call, member access, argument, return) as errors.
- **FR-006**: Lint MUST forbid default exports in project source code, except where a tool
  requires a default export in its own configuration file.
- **FR-007**: Lint and format checks MUST pass with zero errors and zero warnings on the whole
  repository after this feature.

**Framework baseline**

- **FR-008**: All NestJS packages MUST resolve to one exact, identical version: the latest
  published 11.x patch at implementation time (11.2.12 as of 2026-11-27). 11.0.16 is rejected as
  the baseline because it depends on a deprecated, vulnerable upload library (multer 1.x) that
  would fail the vulnerability gate (FR-016). The constitution's stated baseline (11.0.16) MUST be
  amended to match in a PATCH amendment (v1.0.1) merged before or together with this feature.
  Moving to NestJS 12 is out of scope.

**Continuous integration**

- **FR-009**: An automated pipeline MUST run on every pull request targeting `main` and on every
  push to any branch other than `main` (`main` only changes through merged pull requests).
- **FR-010**: The pipeline MUST implement the seven constitution gates as separately reported
  checks: (1) frozen-lockfile install, (2) strict type-check, (3) lint and format check with zero
  warnings, (4) architecture boundary check, (5) unit and contract tests with coverage gates,
  (6) end-to-end tests, (7) dependency vulnerability scan blocking high and critical findings.
- **FR-011**: Coverage gates MUST be ≥ 90% lines and branches for domain and application layers
  and ≥ 80% overall (Constitution III). Layers with no source files MUST NOT fail the gate.
- **FR-012**: The pipeline MUST use the same runtime version source as local development.
- **FR-013**: The pipeline MUST cache dependencies so that a run with an unchanged lockfile does
  not download packages again.
- **FR-014**: Each gate MUST have a stable name, and the `main` branch protection MUST be updated
  to require all seven checks once they exist.
- **FR-015**: Each gate MUST also be runnable locally with a single documented command, and one
  aggregate command MUST run all locally runnable gates.
- **FR-016**: The vulnerability gate MUST fail on high or critical findings, and MUST support a
  documented, expiring allow-list for accepted exceptions (Constitution V).

**Architecture enforcement**

- **FR-017**: The source tree MUST contain the layer skeleton from Constitution I
  (`domain`, `application`, `infrastructure`, `interface`) organized per bounded context.
- **FR-018**: An automated boundary check MUST fail when:
  - domain code imports anything outside the domain layer (including framework, ORM, HTTP or SDK
    packages);
  - application code imports infrastructure or interface code;
  - one bounded context imports another context's infrastructure.
- **FR-019**: Boundary violations MUST be reported with the source file, the imported module and
  the rule name.
- **FR-020**: The scaffold's default "Hello World" controller, service and their tests MUST be
  removed and replaced by two health endpoints placed in the interface layer:
  - **Liveness** (`/health/live`): reports healthy whenever the process is running, with no
    dependency checks.
  - **Readiness** (`/health/ready`): reports ready only when the database is reachable, and not
    ready (with the failing dependency named, no secrets) otherwise.
  Both endpoints MUST be covered by unit and end-to-end tests, and MUST comply with the layer
  rules without exceptions.

**Local environment**

- **FR-021**: A single command MUST start the database, and optionally the service, locally.
- **FR-022**: The database MUST run as an initialized single-node replica set, initialized
  automatically and idempotently on first start.
- **FR-023**: Database data MUST persist across restarts and MUST be removable with one
  documented command.
- **FR-024**: Ports and credentials MUST be configurable through environment variables, and an
  example environment file listing every variable MUST be committed. Real secrets MUST NOT be
  committed.
- **FR-025**: The end-to-end gate in CI MUST be able to use the same database topology as local
  development.

**Documentation**

- **FR-026**: The README MUST be rewritten to describe the project's purpose, prerequisites, the
  local start command, every gate command, and a link to the constitution, replacing the
  framework's default README.

### Key Entities

- **Quality Gate**: A named, independently reported automated check (seven in total), with a
  pass/fail result, a local command and a CI job. Its name is what branch protection references.
- **Exception Record**: A documented, expiring acceptance of a known vulnerability or rule
  deviation, holding the identifier, reason, owner and expiry date.
- **Layer Rule**: A named constraint on allowed imports between layers or bounded contexts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of pull requests to `main` after this feature are blocked unless all seven
  gates pass. Verified by one deliberately failing pull request per gate.
- **SC-002**: A newcomer with only the runtime, pnpm and the container engine installed goes
  from a clean clone to all local gates passing and the local environment healthy in under
  10 minutes, following only the README.
- **SC-003**: The full pipeline completes in under 10 minutes on a pull request with warm caches.
- **SC-004**: Zero type errors, zero lint errors and zero lint warnings across the repository at
  merge time.
- **SC-005**: Two consecutive frozen installs on different machines produce identical dependency
  trees (no lockfile diff).
- **SC-006**: A deliberately introduced boundary violation is detected in 100% of the three rule
  categories (domain outward, application to infrastructure, cross-context infrastructure).
- **SC-007**: The local environment starts healthy on the first attempt in 10 out of 10
  consecutive cold starts, and multi-document transactions succeed against it.

## Assumptions

- The repository is hosted on GitHub, so the pipeline runs on GitHub Actions with
  GitHub-hosted runners. No self-hosted runners.
- The runtime version stays as declared in `.nvmrc` (currently v26.x).
- Docker (or a compatible engine with Compose support) is available locally and on CI runners.
- The MongoDB image runs as a single-node replica set; multi-node clusters are out of scope.
- This feature does not add Prisma, any schema or any repository adapter; only the database
  runtime. ORM selection remains under `TODO(PRISMA_MONGODB_SUPPORT)` in the constitution.
- Dependency updates beyond the framework baseline and tooling needed for the gates are out of
  scope.
- The existing branch protection on `main` stays in place; this feature only adds required
  status checks to it.
- Contract tests have no adapters to target yet; the gate runs the unit/contract suites and will
  gain contract tests as adapters appear.
- Automated dependency update bots, release automation and deployment pipelines are out of scope.
- Health endpoints expose no metrics yet; the metrics required by Constitution VII arrive with the
  first sync feature.

## Clarifications

### Session 2026-11-27

- Q: NestJS 11.0.16 depends on vulnerable multer 1.x; which version should be pinned? → A: Pin
  the latest 11.x patch (11.2.12 today) and amend the constitution baseline in a PATCH (v1.0.1).
- Q: What happens to the scaffold's "Hello World" controller/service? → A: Replace them with
  `/health/live` and `/health/ready` (readiness checks the database).
