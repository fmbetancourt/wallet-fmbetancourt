# ADR 0002: Enforce architecture boundaries with dependency-cruiser

- **Status**: Accepted
- **Date**: 2026-11-27
- **Feature**: 001-baseline-hardening (US4: T027–T031)
- **Constitution**: Principle I (Hexagonal Architecture & Dependency Rule)

## Context

Principle I requires layer boundaries to be enforced automatically, not by convention. The rules
must exist before the first real domain code lands, and violations must name the rule, the
source file and the imported module (spec FR-019).

## Decision

Use **dependency-cruiser 18** as a dedicated CI gate (`gate-4-architecture`, `pnpm arch:check`)
with five named `forbidden` rules defined in `.dependency-cruiser.cjs`:

| Rule                              | Forbids                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `domain-is-pure`                  | Domain importing anything except its own context domain or `src/shared/domain` |
| `application-no-infrastructure`   | Application importing infrastructure, interface or npm packages                |
| `no-cross-context-infrastructure` | A context importing another context's infrastructure                           |
| `shared-domain-is-pure`           | The shared kernel importing anything outside itself                            |
| `no-circular`                     | Circular import chains                                                         |

"Same context" is expressed with regex back-references (`$1`), so new bounded contexts are
covered without editing the rules.

Each rule has a violating fixture in `test/architecture/fixtures/<rule-name>/`.
`test/architecture/boundaries.spec.ts` asserts that each fixture is reported under exactly its
own rule, and that the real `src/` tree has zero violations. The test calls the CLI as a child
process because dependency-cruiser is ESM-only and the Jest VM cannot `import()` it.

## Alternatives considered

- **eslint-plugin-boundaries**: merges the architecture signal into the lint gate, so a
  boundary violation would look like a style error.
- **Nx module boundaries**: requires adopting the Nx workspace model for a single app.
- **TypeScript project references**: cannot express "same context" rules.

## Consequences

- Architecture violations fail CI with a dedicated, clearly named check.
- Rules are data (regexes): adding a layer or a new kind of rule means editing one file plus one
  fixture.
- Because npm imports resolve to `node_modules/`, the application layer cannot depend on NestJS.
  Use cases are wired in modules with `useFactory` (see tasks T043, T047).
