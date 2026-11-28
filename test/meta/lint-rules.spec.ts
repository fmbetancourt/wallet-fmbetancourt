import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

// Proves the lint gate rejects unsafe code as errors, not warnings (spec FR-005, FR-006).
// ESLint runs as a child process: its config loader uses dynamic import(), which the Jest VM
// does not support without experimental flags.
const ROOT = join(__dirname, '..', '..');
const FIXTURES = join(__dirname, 'fixtures', 'lint');
const ESLINT_BIN = join(ROOT, 'node_modules', '.bin', 'eslint');
const ERROR_SEVERITY = 2;

interface LintMessage {
  readonly ruleId: string | null;
  readonly severity: number;
}

interface LintResult {
  readonly messages: readonly LintMessage[];
}

function lintFixture(fixture: string): readonly LintMessage[] {
  // Fixtures are ignored by the repository lint run, so ignore patterns are disabled here.
  const run = spawnSync(
    ESLINT_BIN,
    ['--no-ignore', '--format', 'json', join(FIXTURES, fixture)],
    { cwd: ROOT, encoding: 'utf8' },
  );
  const results = JSON.parse(run.stdout) as readonly LintResult[];
  return results.flatMap((result) => result.messages);
}

describe('lint rules', () => {
  it.each([
    ['explicit-any.ts', '@typescript-eslint/no-explicit-any'],
    ['unsafe-member-access.ts', '@typescript-eslint/no-unsafe-member-access'],
    ['default-export.ts', 'no-restricted-syntax'],
  ])(
    '%s is reported by %s as an error',
    (fixture, ruleId) => {
      const matching = lintFixture(fixture).filter(
        (message) => message.ruleId === ruleId,
      );

      expect(matching.length).toBeGreaterThan(0);
      expect(
        matching.every((message) => message.severity === ERROR_SEVERITY),
      ).toBe(true);
    },
    30_000,
  );
});
