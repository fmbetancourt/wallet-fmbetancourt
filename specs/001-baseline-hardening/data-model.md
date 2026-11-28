# Phase 1 Data Model: Project Baseline Hardening

**Date**: 2026-11-27 | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

This feature has no persisted business data. Its "entities" are configuration artifacts and the
small runtime types behind the health endpoints. Each one has an owner file, a schema and the
rules that validate it.

---

## 1. Quality Gate

The CI job contract, with the source of truth in [contracts/ci-gates.md](./contracts/ci-gates.md).

| Field | Type | Rules |
|---|---|---|
| `id` | `gate-<n>-<slug>` | Stable. It is the job `name:`, so branch protection matches it exactly. Renaming one is a breaking change. |
| `order` | 1–7 | Matches the constitution's gate list. |
| `localCommand` | pnpm script | Must exist in `package.json`; `pnpm verify` runs gates 2–5 and 7. |
| `needs` | gate id[] | Every gate except `gate-1-install` depends on `gate-1-install`. |
| `blocking` | boolean | Always `true`. |

## 2. Audit Exception Record

File: `security/audit-exceptions.json`. Validated by `scripts/check-audit-exceptions.ts` with a
Zod schema.

```text
AuditExceptionFile {
  version: 1
  exceptions: AuditException[]
}

AuditException {
  id:        string   // GHSA id, regex ^GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$
  package:   string   // affected package name
  severity:  "high" | "critical"
  reason:    string   // ≥ 20 chars; why it is not exploitable or not fixable yet
  owner:     string   // GitHub handle of the accountable maintainer
  createdAt: string   // ISO date YYYY-MM-DD
  expiresAt: string   // ISO date; must be > createdAt and ≤ createdAt + 90 days
  issue?:    string   // URL of the tracking issue
}
```

**Rules**:

- A record with `expiresAt` earlier than today (UTC) makes the gate fail.
- Duplicate `id` values are rejected.
- The file may hold an empty `exceptions` array; this is the expected steady state.
- Only `id` values from non-expired records are mirrored into pnpm's audit ignore list.

**State transitions**: `active` → `expired` (by date alone; no manual state field).

## 3. Layer Rule

File: `.dependency-cruiser.cjs`.

| Rule name | From | Forbidden to | Severity |
|---|---|---|---|
| `domain-is-pure` | `src/contexts/<ctx>/domain/**` | Anything except the same context's `domain/**`, `src/shared/domain/**` | error |
| `application-no-infrastructure` | `src/contexts/<ctx>/application/**` | `src/contexts/*/infrastructure/**`, `src/contexts/*/interface/**`, any npm package except an explicit allow-list (empty today) | error |
| `no-cross-context-infrastructure` | `src/contexts/<a>/**` | `src/contexts/<b>/infrastructure/**` where `b ≠ a` | error |
| `no-circular` | any | circular import chain | error |
| `shared-domain-is-pure` | `src/shared/domain/**` | any npm package, `src/contexts/**` | error |

**Validation**: each rule has a fixture under `test/architecture/fixtures/<rule-name>/` and a test
asserting that dependency-cruiser reports exactly that rule name. The fixtures are excluded from
the main cruise.

## 4. Application Configuration

The source of truth is the Zod schema in
`src/shared/infrastructure/config/env.schema.ts`. The contract is
[contracts/configuration.md](./contracts/configuration.md).

```text
AppConfig {
  nodeEnv:              "development" | "test" | "production"
  port:                 integer 1–65535            (default 3000)
  mongodbUri:           string, mongodb:// or mongodb+srv:// scheme
  healthDbTimeoutMs:    integer 100–10000          (default 1000)
}
```

**Rules**:

- The configuration is parsed once at bootstrap and frozen.
- On failure, the process exits with code 1 and logs only the invalid key names and the reasons.
  Values are never logged, because they can be secrets.

## 5. Probe Result (domain-free application type)

Defined in `src/contexts/platform/application/ports/database-probe.port.ts`.

```text
ProbeResult =
  | { status: "up";   latencyMs: number }
  | { status: "down"; reason: "timeout" | "unreachable" | "error" }
```

**Rules**:

- `reason` is a closed enum. The raw driver error is logged with the correlation ID, never
  returned to the HTTP client (Constitution V).

## 6. Health Report (HTTP view)

The shape follows Terminus. The contract is
[contracts/health-api.yaml](./contracts/health-api.yaml).

| Endpoint | `status` values | HTTP |
|---|---|---|
| `GET /health/live` | `ok` | 200 always while the process serves requests |
| `GET /health/ready` | `ok` / `error` | 200 / 503 |

**Readiness state transitions**: `not-ready` → `ready` when the probe returns `up`; `ready` →
`not-ready` when it returns `down`. No caching: every request probes, bounded by
`healthDbTimeoutMs`.
