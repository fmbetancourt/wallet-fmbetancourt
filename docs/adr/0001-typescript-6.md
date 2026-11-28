# ADR 0001: TypeScript 6.0 instead of 7.0

- **Status**: Accepted
- **Date**: 2026-11-27
- **Feature**: 001-baseline-hardening (T004, T005, T018)
- **Constitution**: Principle VIII (Type Safety & Clean Code)

## Context

TypeScript 7.0 (the native Go compiler) is the latest release. The tools that sit on top of the
compiler have not caught up yet:

| Tool              | Version | Peer range for `typescript` |
| ----------------- | ------- | --------------------------- |
| ts-jest           | 29.4.15 | `>=4.3 <7`                  |
| typescript-eslint | 8.74.0  | `>=4.8.4 <6.1.0`            |

## Decision

Pin **TypeScript 6.0.3**, the newest release both tools accept, and adapt the configuration to
the TS 6 defaults found during implementation:

- `baseUrl` is deprecated and was removed (no path aliases are used).
- `types` defaults to `[]`, so `@types/node` (26.x) and `@types/jest` are listed explicitly.
- `rootDir` must be explicit when `outDir` is set (TS5011): `.` in `tsconfig.json`, `./src` in
  `tsconfig.build.json` (keeps `dist/main.js`).

## Alternatives considered

- **TypeScript 7.0**: blocked by the peer ranges above.
- **TypeScript 5.9**: compatible, but one major further from the TS 7 migration, without the TS 6
  deprecation warnings that prepare the codebase for it.

## Upgrade trigger

Move to TypeScript 7 when both ts-jest and typescript-eslint publish peer ranges that include
`7.x`. Re-run `pnpm verify` and the e2e suite, then update this ADR.
