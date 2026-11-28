# ADR 0005: Local container runtime (Docker or Podman)

- **Status**: Accepted
- **Date**: 2026-11-27
- **Feature**: 001-baseline-hardening (T039–T041, T050)
- **Constitution**: Technology Stack › Containerization

## Context

The constitution requires the service and its dependencies to start with a single
`docker compose up`. CI runs on GitHub-hosted runners with Docker Compose v2. The maintainer's
machine runs Podman 6.2 (`podman-machine-default`, applehv) with no Docker daemon.

## Decision

- `compose.yaml` uses only Compose Spec features supported by both engines.
- `scripts/compose.sh` runs `docker compose` when available and otherwise `podman compose`. The
  `db:*` pnpm scripts go through it.
- With Podman, the compose provider is **Docker Compose v2** (`brew install docker-compose`),
  which `podman compose` delegates to. That is the same engine CI uses, so `--wait` and
  healthchecks behave the same locally and in CI. `podman-compose` (the Python
  reimplementation) was not adopted.

## Verification (T041, 2026-11-27)

Podman 6.2.1 + Docker Compose 5.8.1 provider, `mongo:8.0.38`:

| Check                                                      | Result                                                         |
| ---------------------------------------------------------- | -------------------------------------------------------------- |
| `podman compose up -d --wait mongo` honors the healthcheck | Yes: returns only after the replica set has a writable primary |
| 10 cold starts (`db:reset` between runs)                   | **10/10 healthy on the first attempt**, 7–8 s each (SC-007)    |
| Restart with existing volume                               | Idempotent: no re-initiation, data persisted, state `PRIMARY`  |
| Full `compose up -d --wait --build` (mongo + app)          | Image built, app healthy in 26 s; `/health/ready` 200          |
| Database stopped while app runs                            | `/health/ready` 503 `unreachable`, `/health/live` 200          |
| Database restarted                                         | `/health/ready` back to 200 without restarting the app         |

## Known local pitfall: stale Docker credential helpers

A leftover `~/.docker/config.json` from Docker Desktop (`"credsStore": "desktop"`, or a
`docker-credential-gcloud` helper) makes both Podman and Docker Compose fail to pull **public**
images (`docker-credential-desktop: executable file not found`). Either remove the stale entries
from that file, or point the tools at an empty configuration for this project:

```bash
mkdir -p ~/.config/wallet-sync/docker && echo '{}' > ~/.config/wallet-sync/docker/config.json
export DOCKER_CONFIG=~/.config/wallet-sync/docker
podman pull --authfile ~/.config/wallet-sync/docker/config.json docker.io/library/mongo:8.0.38
```

## Consequences

- The same `compose.yaml` serves local development (Docker or Podman) and CI (Docker).
- Podman users need one extra Homebrew package (`docker-compose`).
