import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

// Each fixture breaks exactly one layer rule (data-model.md §3 Layer Rule, spec FR-018,
// FR-019, SC-006). dependency-cruiser runs as a child process because it is ESM-only.
const ROOT = join(__dirname, '..', '..');
const FIXTURES = join(__dirname, 'fixtures');
const DEPCRUISE_BIN = join(ROOT, 'node_modules', '.bin', 'depcruise');
const CONFIG = join(ROOT, '.dependency-cruiser.cjs');

interface Violation {
  readonly from: string;
  readonly to: string;
  readonly rule: { readonly name: string; readonly severity: string };
}

interface CruiseOutput {
  readonly summary: { readonly violations: readonly Violation[] };
}

function cruise(cwd: string): readonly Violation[] {
  const run = spawnSync(
    DEPCRUISE_BIN,
    ['src', '--config', CONFIG, '--output-type', 'json'],
    { cwd, encoding: 'utf8' },
  );
  if (run.stdout === '') {
    throw new Error(`dependency-cruiser produced no output: ${run.stderr}`);
  }
  return (JSON.parse(run.stdout) as CruiseOutput).summary.violations;
}

describe('architecture boundaries', () => {
  it.each([
    'domain-is-pure',
    'application-no-infrastructure',
    'no-cross-context-infrastructure',
    'shared-domain-is-pure',
  ])(
    'fixture "%s" is reported exactly once under its own rule name',
    (ruleName) => {
      const violations = cruise(join(FIXTURES, ruleName));

      expect(violations).toHaveLength(1);
      expect(violations[0]?.rule).toEqual({
        name: ruleName,
        severity: 'error',
      });
      expect(violations[0]?.from).toMatch(/^src\//);
      expect(violations[0]?.to).not.toBe('');
    },
    60_000,
  );

  it('reports a circular dependency under "no-circular" only', () => {
    const violations = cruise(join(FIXTURES, 'no-circular'));

    expect(violations.length).toBeGreaterThan(0);
    expect(violations.every((v) => v.rule.name === 'no-circular')).toBe(true);
  }, 60_000);

  it('finds no violations in the real source tree', () => {
    expect(cruise(ROOT)).toEqual([]);
  }, 60_000);
});
