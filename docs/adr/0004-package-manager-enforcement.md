# ADR 0004: Package manager enforcement

- **Status**: Accepted
- **Date**: 2026-11-27
- **Feature**: 001-baseline-hardening (T024, T025)
- **Constitution**: Technology Stack › Package manager

## Context

The constitution mandates pnpm as the only package manager. Node 26 no longer ships Corepack,
so the `packageManager` field alone is not enforced by the runtime. The plan (research.md R4)
proposed two layers: `devEngines.packageManager` for npm, and `preinstall: npx only-allow pnpm`
for the rest.

## Verification (T025)

Run on 2026-11-27 in a clean copy of the repository, with npm 11.20.0, yarn 1.22.22 and
pnpm 12.23.0 on Node 26.13.1.

| Command                          | Result                                                                   |
| -------------------------------- | ------------------------------------------------------------------------ |
| `npm install`                    | Rejected: `EBADDEVENGINES Invalid name "pnpm" does not match "npm"`      |
| `yarn install`                   | Rejected: Yarn checks the `packageManager` field and refuses to run      |
| `pnpm install --frozen-lockfile` | Succeeds; `git status --porcelain` is empty; no foreign lockfile created |

**Finding**: the planned `preinstall: npx -y only-allow@1.2.2 pnpm` **breaks `pnpm install`**.
`npx` is npm, and npm honors `devEngines` inside the project, so `npx` itself fails with
`EBADDEVENGINES`, and the preinstall step fails for pnpm too.

## Decision

- Keep `"packageManager": "pnpm@12.23.0"` and
  `"devEngines": { "packageManager": { "name": "pnpm", "onFail": "error" } }`.
- Replace the `npx only-allow` call with `"preinstall": "node scripts/only-pnpm.cjs"`. This is a
  dependency-free script that checks `npm_config_user_agent` starts with `pnpm/`, the same
  heuristic `only-allow` uses, with no network access and no npm invocation.

## Consequences

- Installs work offline and in Docker builds without fetching `only-allow`.
- One fewer third-party package runs on every install.
- npm refuses **every** command inside the project, including read-only ones such as
  `npm view`. Use `pnpm view` instead. Docker builds install pnpm before copying
  `package.json`.
- `test/meta/package-manager.spec.ts` pins the exact enforcement configuration.
