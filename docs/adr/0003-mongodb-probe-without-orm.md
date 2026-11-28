# ADR 0003: MongoDB readiness probe without an ORM

- **Status**: Accepted (re-evaluate in the first persistence feature)
- **Date**: 2026-11-27
- **Feature**: 001-baseline-hardening (T042–T047)
- **Constitution**: Technology Stack › Persistence; plan.md Complexity Tracking #2

## Context

The constitution names Prisma as the ORM. Prisma ORM 7 does not support MongoDB, and Prisma 6.x
is past end of support (`TODO(PRISMA_MONGODB_SUPPORT)`). The readiness endpoint only needs to
answer "does the database respond to a ping within the timeout?".

## Decision

Implement `DatabaseProbePort` with `MongoDatabaseProbe`, which uses the official `mongodb`
driver 7.x:

- Runs `{ ping: 1 }` with `serverSelectionTimeoutMS`, `connectTimeoutMS` and `socketTimeoutMS`
  all bounded by `HEALTH_DB_TIMEOUT_MS`.
- Creates the client lazily, so readiness recovers after an outage without a restart.
- Maps driver errors to the closed reason enum `timeout | unreachable | error`, and logs the raw
  error with credentials redacted.

The port lives in the application layer, so the adapter can be replaced without touching the use
case or the HTTP layer (constitution I).

## Alternatives considered

- **Introduce Prisma now**: would force the ORM-version decision inside an unrelated feature.
- **Terminus `MongooseHealthIndicator`**: pulls in Mongoose, a competing ODM.

## Consequences

- One extra runtime dependency (`mongodb`) until the persistence feature decides on Prisma.
- The adapter honors the shared port contract (`test/contract/database-probe.contract.ts`),
  run against both the in-memory fake and the real database.
- Jest e2e runs with `--experimental-vm-modules`: driver 7 loads `os` via dynamic `import()`;
  without the flag the handshake metadata is empty and the server rejects the connection. This
  affects only the Jest VM, not the application.

## Re-evaluation trigger

The first feature that introduces persistence must either replace this adapter with a
Prisma-backed `DatabaseProbePort` or confirm this ADR.
