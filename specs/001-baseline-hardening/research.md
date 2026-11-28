# Phase 0 Research: Project Baseline Hardening

**Date**: 2026-11-27 | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

Versions below were checked against the npm registry, Docker Hub and GitHub Releases on
2026-11-27. Items marked **[VERIFY]** are reasoned but not yet proven on this repository; each one
has a validation step in [quickstart.md](./quickstart.md).

---

## R1. TypeScript version

- **Decision**: TypeScript **6.0.x** (6.0.3).
- **Rationale**: TypeScript 7.0.2 (native Go compiler) is the latest release, but the tools around
  it have not caught up: `ts-jest@29.4.15` declares `typescript >=4.3 <7`, and
  `typescript-eslint@8.74.0` declares `typescript >=4.8.4 <6.1.0`. 6.0 is the newest version both
  accept. TS 6.0 already turns `strict` on by default and deprecates `baseUrl`, so the current
  `tsconfig.json` must drop `baseUrl` (no path aliases are used today).
- **Implementation finding (T005)**: TS 6.0 also changes two defaults. `types` now defaults to
  `[]`, so `@types/node` and `@types/jest` must be listed explicitly; and `rootDir` defaults to
  the tsconfig folder, so `tsconfig.build.json` sets `rootDir: ./src` to keep `dist/main.js`. TS 6 also errors (TS5011)
  when `outDir` is set without an explicit `rootDir`, so the base `tsconfig.json` sets `rootDir: .`.
  The incremental `.tsbuildinfo` goes to `dist/` and is gitignored.
  `@types/node` moves to 26.x to match the runtime.
- **Alternatives considered**:
  - TS 5.9.3: also compatible, but one major further from the TS 7 migration.
  - TS 7.0: blocked by ts-jest and typescript-eslint peer ranges.

## R2. Strict compiler settings (FR-004)

- **Decision**: `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`,
  `noPropertyAccessFromIndexSignature`, `useUnknownInCatchVariables` (implied by strict). Remove
  every explicit `false` override (`noImplicitAny`, `strictBindCallApply`,
  `noFallthroughCasesInSwitch`). Add a `typecheck` script running `tsc --noEmit -p tsconfig.json`
  that covers `src/` and `test/`.
- **Rationale**: These are the flags required by Constitution VIII plus three cheap safety flags
  with no known conflict with NestJS decorators.
- **Alternatives considered**: `@tsconfig/strictest` as a base. Rejected because it also enables
  `checkJs` and `noUnusedLocals`/`noUnusedParameters`, which fail on NestJS constructor
  injection patterns.

## R3. Lint rules (FR-005, FR-006, FR-007)

- **Decision**:
  - Use `typescript-eslint` `strictTypeChecked` + `stylisticTypeChecked`, replacing
    `recommendedTypeChecked`.
  - Set `no-explicit-any` and all `no-unsafe-*` rules to `error`.
  - Ban default exports with core `no-restricted-syntax` (`ExportDefaultDeclaration`,
    `ExportNamedDeclaration > ExportSpecifier[exported.name='default']`), with an override for
    root config files (`*.config.*`).
  - Split scripts: `lint` (check with `--max-warnings 0`) and `lint:fix`. Add `format:check`
    (`prettier --check`).
  - ~~ESLint stays on 9.x~~ **Superseded during T017**: npm marks ESLint 9.39.5 as "no longer
    supported", so staying on it would put the vulnerability gate at risk. Upgraded to **ESLint
    10.16.0** (+ `@eslint/js` 10.0.1, `defineConfig` from `eslint/config`), supported by
    typescript-eslint 8.74. `@eslint/eslintrc` was unused and removed.
  - The lint-rule test (T017) runs the ESLint CLI as a child process: ESLint's config loader uses
    dynamic `import()`, which the Jest VM rejects without `--experimental-vm-modules`.
  - `Logger.overrideLogger(new ConsoleLogger({ json: true }))` replaces the `logger` option of
    `NestFactory.create`, because `no-unsafe-class-instance-assignment` rejects object literals
    typed as Nest's (non-exported) `NestApplicationContextOptions` class.
- **Rationale**: Built-in rules avoid adding `eslint-plugin-import`. Splitting check from fix
  keeps CI from silently rewriting code.
- **Alternatives considered**: `eslint-plugin-import-x/no-default-export`. Rejected as an extra
  dependency for a single rule.

## R4. Package manager: pnpm migration and enforcement (FR-001–FR-003)

- **Decision**:
  - **pnpm 12.x** (12.23.0), declared in `package.json#packageManager` with its integrity hash.
  - Delete `package-lock.json` and generate `pnpm-lock.yaml` with `pnpm import` (preserves the
    resolved versions), then apply the version changes.
  - Reject other package managers in two ways:
    - `devEngines.packageManager` `{ name: "pnpm", onFail: "error" }`, which npm ≥ 10.9 enforces
      **[VERIFY]**.
    - `"preinstall": "npx -y only-allow@1.2.2 pnpm"` as a fallback for yarn and older npm.
    - **Verified and changed (T025, ADR 0004)**: `devEngines` rejects npm, and yarn 1.22 rejects the
      `packageManager` field. `npx` is npm, so `npx only-allow` fails inside the project and broke
      `pnpm install`; it was replaced by the offline guard `node scripts/only-pnpm.cjs`.
  - pnpm settings (`auditConfig`, allowed dependency build scripts) live in `pnpm-workspace.yaml`,
    as pnpm ≥ 10 expects. **Verified (T003)**: pnpm 12 fails install with `ERR_PNPM_IGNORED_BUILDS`
    on unapproved build scripts; approvals live under `allowBuilds:` (`'@parcel/watcher': false`,
    an optional native watcher of `jest-haste-map` that ships prebuilt binaries).
  - Node 26 no longer ships Corepack. Locally, pnpm is installed via its standalone installer or
    Homebrew. In CI, `pnpm/action-setup` reads the version from `packageManager`.
- **Rationale**: `pnpm import` avoids an unplanned mass upgrade. Two layers of enforcement cover
  npm, yarn and future npm versions.
- **Alternatives considered**: Corepack. Rejected because it was removed from Node ≥ 25
  distributions and would be an extra install step.

## R5. NestJS version pin (FR-008)

- **Decision**: Pin **exactly 11.2.12** (no `^`) for `@nestjs/common`, `@nestjs/core`,
  `@nestjs/platform-express` and `@nestjs/testing`. Pin the dev tooling `@nestjs/cli` to 11.0.24
  and `@nestjs/schematics` to its latest 11.x. Add a unit test (`test/meta/`) asserting that all
  runtime `@nestjs/*` packages resolve to one identical version.
- **Rationale**: `@nestjs/platform-express@11.2.12` depends on `multer@2.5.0` and
  `express@5.2.1`, which resolves the advisory that triggered the constitution 1.0.1 amendment.
  CLI and schematics have their own release cadence, so "identical version" applies to runtime
  packages only.
- **Alternatives considered**: NestJS 12.6.3. Out of scope; a major upgrade needs a constitution
  review.

## R6. Architecture boundary check (FR-017–FR-019)

- **Decision**: **dependency-cruiser 18.x**, configured in `.dependency-cruiser.cjs` and run by the
  `arch:check` script. It has five named `forbidden` rules, specified in
  [data-model.md §3](./data-model.md):
  1. `domain-is-pure`: `src/contexts/*/domain` may import only the same context's domain or
     `src/shared/domain`.
  2. `application-no-infrastructure`: `application` must not import `infrastructure` or
     `interface`.
  3. `no-cross-context-infrastructure`: a context must not import another context's
     `infrastructure`.
  4. `shared-domain-is-pure`: `src/shared/domain` imports no npm package and no context.
  5. `no-circular`: no circular import chains.

  The output format is `err-long`, which names the rule, the source file and the target module
  (FR-019). Fixtures under
  `test/architecture/fixtures/` prove that each rule fires (SC-006).
- **Rationale**: Runs as its own CI gate, has first-class regex rules for path groups
  (`$1` back-references cover "same context"), and its error messages name the rule. Node engine
  range `^22 || ^24 || >=26` matches the runtime.
- **Alternatives considered**:
  - `eslint-plugin-boundaries`: mixes the architecture gate into the lint gate, losing the
    separate signal.
  - Nx module boundaries: too heavy for a single app.
  - TS project references: cannot express "same context" rules.

## R7. Coverage gates on layers with no code (FR-011, edge case)

- **Decision**: A typed `jest.config.ts` replaces the inline `jest` block in `package.json`. It
  builds `coverageThreshold` dynamically:
  - `global: { lines: 80, branches: 80, functions: 80, statements: 80 }`.
  - For each layer glob (`./src/contexts/*/domain/**`, `./src/contexts/*/application/**`,
    `./src/shared/domain/**`), add `{ lines: 90, branches: 90 }` **only when the glob matches at
    least one non-test `.ts` file**.
- **Rationale**: Jest fails with "Coverage data for <glob> was not found" when a threshold glob
  matches no files. That would break the gate on the empty skeleton and violate the spec edge
  case. Building thresholds dynamically keeps the rule strict as soon as a file appears.
- **Alternatives considered**: `.gitkeep`-only layers plus placeholder code. Rejected because it
  creates fake code just to satisfy tooling.
- **Implementation finding (T047)**: `emitDecoratorMetadata` emits `typeof X === 'undefined'`
  branches for every injected constructor parameter of decorated Nest classes; istanbul and v8
  both count them as uncovered. This only affects the interface layer (global 80% threshold).
  Domain and application are framework-free by rule, so their 90% thresholds are unaffected.
- Known cosmetic warning: Node prints `MODULE_TYPELESS_PACKAGE_JSON` when `jest.config.mts`
  imports `test/support/coverage-thresholds.ts` as ESM. It does not affect results.

## R8. Test runner

- **Decision**: Keep **Jest 30 + ts-jest 29.4** (NestJS default). Use two projects:
  - `unit`: `src/**/*.spec.ts` plus `test/meta`, `test/architecture` and `test/contract`.
  - `e2e`: `test/e2e/**/*.e2e-spec.ts`, using its own config with `maxWorkers: 1`.
- **Rationale**: Zero migration cost, and compatible with TS 6 (R1).
- **Implementation finding (T008, corrected in T019)**: on Node 26, Jest 30 loads TypeScript
  config files with Node's native type stripping, not `ts-node`. A `.ts` config with imports is
  loaded as ESM, so relative imports need the `.ts` extension and `__dirname` is unavailable. The
  unit config is therefore `jest.config.mts` (ESM for TypeScript too, `import.meta.dirname`), and
  `ts-node` was removed as an unused dependency.
- **Alternatives considered**: Vitest. It is faster and ESM-native, but needs SWC for
  `emitDecoratorMetadata`, which adds risk unrelated to this feature.

## R9. Health endpoints (FR-020)

- **Decision**:
  - Use `@nestjs/terminus` **11.1.1** (the 11.x line, to stay on the framework major), in the
    interface layer of a `platform` bounded context.
  - The readiness check calls an application port `DatabaseProbePort.ping(): Promise<ProbeResult>`
    through a custom Terminus health indicator.
  - The port is implemented in infrastructure by `MongoDatabaseProbe`, using the official
    `mongodb` driver **7.x** (7.9.1) and running `{ ping: 1 }` with a 1-second timeout.
  - Liveness runs no checks.
- **Rationale**: Prisma is not introduced in this feature (TODO(PRISMA_MONGODB_SUPPORT)), so the
  probe needs a minimal driver behind a port. A future Prisma adapter can replace it without
  touching the use case or controller (Constitution I). Terminus gives a standard response
  shape and HTTP 503 handling.
- **Alternatives considered**:
  - Terminus `MongooseHealthIndicator`: pulls in Mongoose, a competing ODM.
  - A hand-written controller without Terminus: reinvents status aggregation.
  - Terminus 12.x: its peer range accepts Nest 11, but it belongs to the Nest 12 release line.

## R10. Configuration and secrets (FR-024, Constitution V)

- **Decision**:
  - The `AppConfig` (DI token `APP_CONFIG`) is backed by a **Zod 4** schema validating `process.env` at boot. On failure the
    process exits with a list of the invalid keys, never their values.
  - `.env` is loaded with Node's native `--env-file-if-exists=.env`; no `dotenv` and no
    `@nestjs/config`.
  - `.env.example` is committed and `.env` is gitignored.
  - Variables: `NODE_ENV`, `PORT`, `MONGODB_URI`, `MONGO_PORT`, `HEALTH_DB_TIMEOUT_MS`. See
    [contracts/configuration.md](./contracts/configuration.md).
- **Rationale**: Fewer dependencies and fail-fast typed config. `@nestjs/config` adds little on
  top of Zod.
- **Alternatives considered**: `@nestjs/config` with Joi, which is untyped at the call site.

## R11. Local MongoDB replica set (FR-021–FR-025)

- **Decision**:
  - Image `mongo:8.0.38`, pinned to an exact patch.
  - Started with `--replSet rs0 --bind_ip_all`.
  - The healthcheck initializes the replica set idempotently: it runs `rs.status()` and, if that
    errors, `rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})`, then reports
    healthy once the node is `PRIMARY`.
  - Named volume `mongo-data`.
  - Port published as `127.0.0.1:${MONGO_PORT:-27017}:27017`, so it is not exposed on the LAN.
  - Clients connect with `?directConnection=true`.
  - No authentication locally. Justification: it is reachable only on loopback, and replica-set
    authentication requires a keyfile, which adds secret management to local development with
    no security gain.
  - Service `app` (no profile) builds from a multi-stage `Dockerfile`, so a plain `docker compose up`
    starts mongo + app (constitution Stack › Containerization).
- **Rationale**:
  - **MongoDB version**: 8.0 is the long-support major line. 8.3 is a rapid release, and 9.0 is
    recent enough that Prisma's MongoDB support for it is unconfirmed.
  - **Topology**: a single-node replica set is the minimum needed for multi-document
    transactions.
  - **`directConnection`**: avoids host-name mismatches between the host machine and containers.
- **Alternatives considered**:
  - GitHub Actions `services:`: cannot pass `--replSet` to the container command, so CI uses
    `docker compose up --wait` instead.
  - `mongodb-memory-server`: fast, but not the same topology or binary as production.
- **Local environment finding**: this machine has **Podman** (`/opt/homebrew/bin/podman`) and no
  Docker daemon or Compose v2 plugin. The compose file uses only Compose Spec features that
  `podman compose` supports. The quickstart documents both runtimes. **[VERIFY]** that
  `podman compose up --wait` honors healthchecks with the installed provider.
- **Verified (T041, ADR 0005)**: with the Docker Compose v2 provider, `--wait` honors the
  healthcheck; 10/10 cold starts healthy on the first attempt (7–8 s).

## R12. CI pipeline (FR-009–FR-016)

- **Decision**: One workflow, `.github/workflows/ci.yml`.
  - **Triggers**: `pull_request` to `main`; `push` to any branch except `main` (main only
    changes through PRs); `workflow_dispatch`.
  - **Gates**: seven jobs with stable names, defined in
    [contracts/ci-gates.md](./contracts/ci-gates.md). Gates 2–7 depend on `gate-1-install`.
  - **Actions**: `actions/checkout@v7`, `pnpm/action-setup@v6`, `actions/setup-node@v7` with
    `node-version-file: .nvmrc` and `cache: pnpm`. Actions are pinned to their full commit
    SHA, with the version as a comment.
  - **Least privilege**: `permissions: contents: read`; `concurrency` cancels superseded runs on
    the same ref.
  - **E2E**: runs `docker compose up -d --wait mongo` before the tests and
    `docker compose down -v` in an `always()` step.
- **Rationale**: Separate jobs give per-gate pass/fail reporting (SC-001), and the pnpm store
  cache meets FR-013. SHA pinning protects the pipeline from a tag being moved to malicious
  code.
- **Alternatives considered**: A single job with steps. It is faster, but branch protection
  would see only one check.

## R13. Vulnerability gate with expiring exceptions (FR-016)

- **Decision**:
  - The gate runs `pnpm audit --audit-level high` across all dependencies, dev included (a
    compromised build tool can tamper with the artifact).
  - Accepted exceptions live in `security/audit-exceptions.json` (see data-model).
  - `scripts/check-audit-exceptions.ts` fails if any entry is expired or malformed, then mirrors
    the active GHSA ids into pnpm's audit ignore list **[VERIFY pnpm 12 key]**.
  - The gate runs the script first, then `pnpm audit`.
- **Rationale**: pnpm's ignore list has no expiry, so the script adds the expiry rule required by
  Constitution V.
- **Verified (T054)**: pnpm 12 reads `auditConfig.ignoreGhsas` from `pnpm-workspace.yaml`, and
  `pnpm audit --ignore <GHSA>` persists ids there. The script owns that key and mirrors only the
  active exceptions. It lives in `scripts/` with a nested `package.json` (`"type": "module"`), so
  Node runs it as native ESM via type stripping; its test calls the CLI as a child process.
  Baseline on 2026-11-27: 2 moderate advisories (`glob`, `minimatch`, both dev tooling), none
  high or critical.
- **Alternatives considered**: OSV-Scanner. It is broader, but needs another binary in CI.
  Revisit if `pnpm audit` proves unreliable.

## R14. Branch protection update (FR-014)

- **Decision**: After the workflow first runs green on the feature PR, update `main` protection
  with `required_status_checks.strict = true` and `contexts` set to the seven gate names. Do it
  through `gh api`, with an idempotent `scripts/apply-branch-protection.sh` committed for
  reproducibility.
- **Rationale**: GitHub only offers check names that have run at least once. Doing it before the
  first run would block every PR.
