# Wallet Sync

Backend that detects movements in personal financial accounts (MercadoPago and MACH as the MVP)
and keeps a [BudgetBakers Wallet](https://web.budgetbakers.com/) account in sync as soon as each
movement happens.

The project follows a hexagonal architecture on NestJS 11. Its rules (architecture, exactly-once
sync, test-first, money and time correctness, security, resilience, observability, type safety)
are defined in the [project constitution](.specify/memory/constitution.md) and enforced by seven
automated quality gates.

> **Status**: baseline only. The repository has the toolchain, the quality gates, a MongoDB
> replica set and health endpoints. Account sync features come next.

## Prerequisites

| Tool             | Version                                                                  | Notes                                                                                 |
| ---------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Node.js          | see [`.nvmrc`](.nvmrc) (26.x)                                            | `nvm use`                                                                             |
| pnpm             | 12.x                                                                     | `brew install pnpm`. Node 26 ships no Corepack. npm and yarn are rejected on purpose. |
| Container engine | Docker with Compose v2, **or** Podman with the `docker-compose` provider | Podman: `brew install podman docker-compose`                                          |

## Setup

```bash
cp .env.example .env     # adjust if needed; never commit .env
pnpm install
pnpm db:up               # MongoDB 8.0 single-node replica set, waits until healthy
pnpm start:dev           # http://localhost:3000
```

Check the service:

```bash
curl localhost:3000/health/live    # 200 while the process runs
curl localhost:3000/health/ready   # 200 when MongoDB answers, 503 otherwise
```

To run the full stack in containers (MongoDB and the app image):

```bash
docker compose up -d --wait --build    # or: podman compose up -d --wait --build
```

Configuration variables are documented in [`.env.example`](.env.example) and in the
[configuration contract](specs/001-baseline-hardening/contracts/configuration.md). The app fails
fast on invalid configuration and never logs values.

## Quality gates

Every pull request to `main` must pass all seven gates; they are required status checks.

| #   | CI check               | Local command                    | What it enforces                                                                                                                 |
| --- | ---------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `gate-1-install`       | `pnpm install --frozen-lockfile` | Reproducible install, pnpm only                                                                                                  |
| 2   | `gate-2-typecheck`     | `pnpm typecheck`                 | Strict TypeScript (src, test, scripts, configs)                                                                                  |
| 3   | `gate-3-lint`          | `pnpm lint && pnpm format:check` | Type-aware lint, no `any`, no default exports, zero warnings                                                                     |
| 4   | `gate-4-architecture`  | `pnpm arch:check`                | Hexagonal layer boundaries ([ADR 0002](docs/adr/0002-dependency-cruiser.md))                                                     |
| 5   | `gate-5-unit-coverage` | `pnpm test:cov`                  | Unit, contract and meta tests; coverage ≥ 80% global, ≥ 90% domain and application                                               |
| 6   | `gate-6-e2e`           | `pnpm db:up && pnpm test:e2e`    | E2E against a real replica set; CI also builds and checks the app image                                                          |
| 7   | `gate-7-audit`         | `pnpm audit:check`               | No high or critical advisories, except expiring exceptions in [`security/audit-exceptions.json`](security/audit-exceptions.json) |

`pnpm verify` runs gates 2, 3, 4, 5 and 7 locally in one command.

## Database commands

| Command          | Effect                                        |
| ---------------- | --------------------------------------------- |
| `pnpm db:up`     | Start MongoDB and wait for a writable primary |
| `pnpm db:status` | Print the replica set state (`1` = primary)   |
| `pnpm db:stop`   | Stop MongoDB, keep data                       |
| `pnpm db:reset`  | Remove containers and the data volume         |

If pulling public images fails with `docker-credential-desktop` or `docker-credential-gcloud`
"executable file not found", see the stale credential helper note in
[ADR 0005](docs/adr/0005-local-container-runtime.md).

## Project layout

```text
src/
├── main.ts                      # Bootstrap: validated config, JSON logs
├── app.module.ts                # Root composition
├── shared/
│   ├── domain/                  # Shared kernel (framework-free)
│   └── infrastructure/config/   # Zod-validated AppConfig
└── contexts/<context>/
    ├── domain/                  # Entities, value objects (framework-free)
    ├── application/             # Use cases and ports (framework-free)
    ├── infrastructure/          # Adapters (database, provider APIs)
    ├── interface/               # HTTP controllers, schedulers
    └── <context>.module.ts      # Composition root
```

## Documentation

- [Constitution](.specify/memory/constitution.md): non-negotiable project rules
- [Architecture Decision Records](docs/adr/README.md)
- [Feature specs](specs/): spec, plan, research, contracts and tasks per feature (Spec Kit)
