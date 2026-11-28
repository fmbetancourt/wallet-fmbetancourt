# Wallet Sync Constitution

## Core Principles

### I. Hexagonal Architecture & Dependency Rule (NON-NEGOTIABLE)

The system is organized as Ports & Adapters with a strict inward dependency rule.

- Layers are `domain` → `application` → `infrastructure` (adapters) and `interface` (driving
  adapters: HTTP webhooks, schedulers, CLI). Source code dependencies MUST point inward only.
- `domain` MUST NOT import NestJS, Prisma, HTTP clients, SDKs or any framework package. It holds
  entities, value objects, domain events and domain services as plain TypeScript.
- `application` holds use cases and port interfaces (driven ports such as `MovementSourcePort`,
  `BudgetLedgerPort`, `SyncStateRepositoryPort`). It MAY depend on `domain` only.
- Each external system (MercadoPago, MACH, BudgetBakers, the database) is a driven adapter that
  implements a port. Provider DTOs MUST NOT leak past their adapter; an anti-corruption mapper
  translates them into domain types.
- NestJS modules are composition roots only: they wire ports to adapters via DI tokens. Business
  rules MUST NOT live in controllers, guards, interceptors or Nest providers that touch I/O.
- Each bounded context lives in its own module (e.g. `ingestion`, `sync`, `reconciliation`).
  Cross-context calls MUST go through application ports or domain events, never through another
  context's infrastructure.
- Layer boundaries MUST be enforced automatically (lint import rules or a dependency-cruiser
  check in CI), not by convention alone.

**Rationale**: Three volatile external APIs and an unsettled persistence choice (see Stack) make
adapter replaceability a survival property, not a style preference. Adding a third source bank
MUST require a new adapter, not changes to the sync use cases.

### II. Exactly-Once Synchronization (NON-NEGOTIABLE)

Every movement detected in a source account MUST produce exactly one record in BudgetBakers (BB),
regardless of webhook retries, duplicate deliveries, polling overlap or process crashes.

- Each movement has a deterministic identity: `(sourceProvider, sourceAccountId,
  sourceMovementId)`. This key MUST be unique in persistence and MUST be checked before any BB
  write.
- BB offers no client-supplied external ID or idempotency key on record creation. The system
  MUST persist its own mapping `sourceMovementKey → bbRecordId` and treat it as the source of
  truth for "already synced". A crash between the BB write and the mapping write MUST be
  recoverable by a reconciliation lookup against BB (match by amount, date, account and a
  source-key marker written into the record note or label).
- Inbound events MUST follow the Inbox pattern: verify → persist raw payload → acknowledge →
  process asynchronously. Outbound BB writes MUST follow the Outbox pattern so that domain state
  and pending BB commands commit together.
- Updates and reversals at the source (refunds, chargebacks, reversed payments) MUST map to a
  patch or compensating record in BB, never to a second independent record.
- Webhooks are a latency optimization, not the guarantee. A scheduled reconciliation job MUST
  compare source movements against the sync mapping over a sliding window and heal gaps.
- Every source adapter MUST declare its detection strategy (`push` webhook, `pull` polling, or
  both) and its guaranteed coverage of movement types. Movement types a source cannot emit MUST
  be documented in the feature spec, not silently ignored.

**Rationale**: The product's single goal is "BB stays in sync as soon as a movement happens".
Duplicates corrupt budgets; gaps erode trust. Both failure modes are certain under at-least-once
delivery (MercadoPago retries every 15 minutes until acknowledged) unless designed out.

### III. Test-First Development (NON-NEGOTIABLE)

- Red-Green-Refactor is mandatory: a failing test MUST exist and be observed failing before the
  production code that satisfies it is written.
- `domain` and `application` layers MUST be covered by fast unit tests with in-memory fakes of
  ports; no network, database or NestJS testing module required.
- Every adapter MUST have contract tests against recorded provider payloads (fixtures taken from
  the official docs or sandbox) covering success, error, rate-limit (`429`) and malformed input.
- Every port MUST have a shared contract test suite run against both its in-memory fake and its
  real adapter, so the fake cannot drift from reality.
- End-to-end tests MUST cover the full path: signed webhook in → BB record out (BB mocked at
  the HTTP boundary), including duplicate delivery and out-of-order delivery.
- Coverage gates: ≥ 90% lines/branches on `domain` and `application`; ≥ 80% overall. A drop
  below the gate fails CI.
- Bug fixes MUST start with a regression test reproducing the bug.

**Rationale**: Financial sync errors are silent; users notice them days later as wrong balances.
Tests are the only practical early warning.

### IV. Monetary & Temporal Correctness

- Money MUST be a `Money` value object holding an integer amount in minor units plus an ISO 4217
  currency code. Binary floating point (`number` with decimals, `parseFloat`) MUST NOT represent
  monetary values anywhere in `domain` or `application`.
- Currency exponents MUST come from ISO 4217 (CLP has 0 decimals, USD has 2). Conversion to and
  from provider formats happens only in adapters and MUST be covered by tests at the exponent
  boundaries.
- Arithmetic across different currencies MUST fail explicitly; no implicit FX conversion.
- Movement direction (income vs. expense vs. transfer) MUST be an explicit domain enum, never
  inferred from the sign of a number at the BB boundary.
- All timestamps MUST be stored and transmitted as UTC ISO 8601 with time component. Business
  logic involving "day" (budgets, statements) MUST use the account's IANA zone
  (`America/Santiago` by default) explicitly.
- BB interprets date-only values as whole UTC days. Adapters MUST send full datetimes to BB so a
  23:30 Chile-time movement is not shifted to the wrong day.
- Time MUST be injected through a `ClockPort`; `new Date()` / `Date.now()` MUST NOT be called in
  `domain` or `application`.

**Rationale**: Rounding and day-boundary errors are the most common and least visible defects in
personal-finance sync.

### V. Credential & Financial Data Security

- Every inbound webhook MUST be authenticated before persistence:
  - MercadoPago: validate the `x-signature` HMAC-SHA256 manifest with the integration secret and
    reject stale timestamps (replay protection).
  - MACH: validate the configured `Authorization` header token with a constant-time comparison.
  - Unauthenticated requests MUST return `401` and MUST NOT be stored.
- Secrets (API tokens, webhook secrets, DB URIs) MUST come from environment or a secret manager,
  validated at boot by a typed config schema. The app MUST fail fast on missing or malformed
  secrets. Secrets MUST NOT be committed, logged, or included in error messages.
- Logs MUST redact tokens, full account numbers, RUT and personal names. Raw webhook payloads
  stored for audit MUST be encrypted at rest or stripped of personal data not needed for sync.
- Outbound calls MUST use TLS; certificate verification MUST NOT be disabled.
- Tokens MUST be scoped to the minimum permissions available and rotatable without a deploy.
- Dependencies MUST be scanned in CI (`pnpm audit` or equivalent); high/critical findings block
  merge unless a documented exception exists.

**Rationale**: The service holds credentials that can read (and in some APIs move) real money.
A leaked token is a direct financial risk, not an abstract one.

### VI. Resilience & Provider Budget Compliance

- Every outbound provider client MUST implement timeouts, bounded retries with exponential
  backoff and jitter, and MUST honor `Retry-After` on `429`.
- BB enforces a shared budget of ~300 requests/hour per client (REST and MCP combined) with
  token-bucket bursts, and returns `409` until its initial sync completes. The BB adapter MUST
  apply a client-side rate limiter below that budget, MUST treat `409` as retryable, and MUST
  prefer batch writes where the API supports them (batches are non-atomic; per-item results MUST
  be handled individually).
- BB caps an account at 60,000 records. The system MUST track the remaining headroom and alert
  before reaching it.
- Webhook endpoints MUST acknowledge within 2 seconds (MercadoPago times out at 22 s) by
  deferring all processing to the async pipeline mandated in Principle II.
- Messages that fail after the retry budget MUST land in a dead-letter store with the error
  cause, and MUST be replayable by an explicit operator command.
- A provider outage MUST degrade the system (queue and retry later), never lose events.

**Rationale**: The BB rate budget is tight enough that a naive one-request-per-movement design
plus retries can exhaust it, and sustained abuse can get the token invalidated.

### VII. Observability & Auditability

- Logs MUST be structured JSON with a correlation ID that follows a movement from webhook
  receipt through BB write.
- Each movement MUST have an auditable state history (`RECEIVED → NORMALIZED → QUEUED → SYNCED |
  FAILED | SKIPPED`) persisted with timestamps and reason codes.
- The service MUST expose health (`/health/live`, `/health/ready`) and metrics for: events
  received per source, sync latency (source timestamp → BB write), retries, DLQ size, BB rate
  budget remaining, and reconciliation drift.
- Sync latency is the primary product metric. Target: p95 < 60 s from webhook receipt to BB
  write under normal provider conditions.

**Rationale**: "Is BB in sync?" must be answerable from data, not by opening the BB app and
eyeballing balances.

### VIII. Type Safety & Clean Code

- TypeScript `strict: true` MUST be enabled, plus `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`. The `any` type MUST NOT be used; untrusted input enters as
  `unknown` and is narrowed by schema validation (Zod or class-validator) at the adapter edge.
- Named exports only; default exports MUST NOT be used.
- SOLID applies: one reason to change per class, depend on abstractions (ports), small
  role-specific interfaces. Design patterns (Strategy for source detection, Adapter, Factory,
  Repository, Specification) are used when they remove a real conditional or coupling, not
  speculatively (YAGNI).
- Domain errors MUST be typed (discriminated unions or dedicated error classes); throwing raw
  strings or generic `Error` from `domain`/`application` is forbidden. A `Result` type is
  preferred for expected failures.
- Code, identifiers, comments and commit messages MUST be in American English. Comments explain
  *why*, not *what*.
- Lint and format (ESLint type-checked rules + Prettier) MUST pass with zero warnings in CI.

**Rationale**: The compiler is the cheapest reviewer available; strictness converts runtime
financial bugs into build failures.

## Technology Stack & Integration Constraints

- **Runtime**: Node.js per `.nvmrc` (currently v26.x). Upgrades require a PR updating `.nvmrc`
  and CI together.
- **Package manager**: pnpm exclusively. `pnpm-lock.yaml` is the only allowed lockfile;
  `package-lock.json` and `yarn.lock` MUST NOT be committed.
- **Framework**: NestJS 11. The baseline is the latest published 11.x patch at adoption time
  (11.2.12 as of 2026-11-27), pinned exactly and identically across all `@nestjs/*` packages.
  Minor/patch upgrades within 11.x are allowed via PR with green CI; a major upgrade requires a
  constitution review.
- **Persistence**: Non-relational databases are preferred; MongoDB is the default choice. Prisma
  is the ORM. Persistence MUST sit behind repository ports (Principle I) so that the ORM can be
  replaced without touching `application` or `domain`.
  - Prisma ORM 7 does not support MongoDB, and Prisma 6.x is past end of support.
    TODO(PRISMA_MONGODB_SUPPORT): the first `/speckit-plan` that introduces persistence MUST
    record the chosen Prisma major and its MongoDB support status in a decision record.
  - Prisma's MongoDB connector requires a replica set for transactions; local and CI
    environments MUST run MongoDB as a replica set.
- **External APIs (MVP)**:
  - MercadoPago (Chile): https://www.mercadopago.cl/developers/es/reference
  - MACH Business API: https://docs.business-api.soymach.com/ (separate sandbox and production
    keys; sandbox at biz-sandbox.soymach.com)
  - BudgetBakers Wallet REST API: https://rest.budgetbakers.com/wallet/reference (requires BB
    Premium; Bearer token)
- **Source coverage caveat**: Both MercadoPago webhooks and the MACH Business API are designed
  for merchants receiving payments. Personal-account movements (card purchases, P2P transfers,
  top-ups) may not be exposed. TODO(SOURCE_DETECTION_FEASIBILITY): each source feature spec MUST
  start with a spike proving which movement types are observable. Alternative adapters (polling
  account activity, parsing transaction notification emails) are allowed behind the same
  `MovementSourcePort`.
- **Configuration**: Typed, validated configuration module; one `.env.example` kept current.
  12-factor: no environment-specific code branches.
- **Containerization**: The service and its dependencies MUST run locally via a single
  `docker compose up` command.

## Development Workflow & Quality Gates

- **Spec-driven flow**: Every feature follows `/speckit-specify` → `/speckit-clarify` (when
  ambiguous) → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`. The plan's
  Constitution Check MUST evaluate Principles I–VIII explicitly and justify any deviation in its
  Complexity Tracking table.
- **Branching**: Trunk-based. Feature branches off `main`, short-lived, merged via PR. Direct
  pushes to `main` are forbidden once CI exists.
- **Commits**: Conventional Commits in English (`feat:`, `fix:`, `chore:`, `refactor:`, `test:`,
  `docs:`). One logical change per commit.
- **CI gates (all MUST pass before merge)**:
  1. `pnpm install --frozen-lockfile`
  2. Type-check (`tsc --noEmit`) with strict settings
  3. Lint + format check, zero warnings
  4. Architecture boundary check (Principle I)
  5. Unit + contract tests with coverage gates (Principle III)
  6. E2E tests
  7. Dependency vulnerability scan (Principle V)
- **Definition of Done**: Acceptance scenarios from the spec pass as automated tests; metrics and
  logs for the new flow exist (Principle VII); `.env.example` and README updated for any new
  configuration; no open TODOs without a linked issue.
- **Decision records**: Choices that constrain future work (ORM version, queue technology,
  detection strategy per source) MUST be captured as ADRs under `docs/adr/`.

## Governance

- This constitution supersedes all other project practices, conventions and templates. When a
  template or guidance file conflicts with it, the constitution wins and the template MUST be
  corrected.
- **Amendments**: Proposed via PR that modifies this file, includes an updated Sync Impact
  Report, and lists the migration impact on existing code. The project currently has a single
  maintainer (TODO(GOVERNANCE_MODEL)), who approves amendments; once collaborators exist,
  amendments require at least one additional maintainer approval.
- **Versioning policy** (semantic):
  - MAJOR: removal or backward-incompatible redefinition of a principle or governance rule.
  - MINOR: new principle or section, or materially expanded guidance.
  - PATCH: clarifications, wording and typo fixes with no semantic change.
- **Compliance review**: Every PR description MUST state which principles the change touches.
  Reviews (human or `/code-review`) MUST verify compliance. `/speckit-analyze` MUST be run
  before `/speckit-implement` on every feature. A full constitution audit against the codebase
  MUST happen at least once per quarter or at each MAJOR dependency upgrade.
- **Exceptions**: A deviation is permitted only when recorded in the plan's Complexity Tracking
  table with the rejected simpler alternative and an expiry or follow-up issue.

**Version**: 1.0.1 | **Ratified**: 2026-11-27 | **Last Amended**: 2026-11-27
