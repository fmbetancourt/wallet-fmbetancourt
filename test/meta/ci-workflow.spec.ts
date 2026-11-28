import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

// Guards the CI contract (contracts/ci-gates.md; data-model.md §1 Quality Gate). Gate ids are
// the required status checks on `main`, so drift here would block or unprotect the branch.
const ROOT = join(__dirname, '..', '..');
const GATE_IDS = [
  'gate-1-install',
  'gate-2-typecheck',
  'gate-3-lint',
  'gate-4-architecture',
  'gate-5-unit-coverage',
  'gate-6-e2e',
  'gate-7-audit',
];

interface Step {
  readonly uses?: string;
  readonly run?: string;
}

interface Job {
  readonly name?: string;
  readonly needs?: string | readonly string[];
  readonly 'timeout-minutes'?: number;
  readonly 'continue-on-error'?: unknown;
  readonly steps?: readonly Step[];
}

interface Workflow {
  readonly on: Readonly<Record<string, unknown>>;
  readonly permissions: unknown;
  readonly concurrency: unknown;
  readonly jobs: Readonly<Record<string, Job>>;
}

const workflow = parse(
  readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8'),
) as Workflow;
const jobs = Object.entries(workflow.jobs);

function allUses(): string[] {
  const actionFile = join(ROOT, '.github/actions/setup/action.yml');
  const composite = parse(readFileSync(actionFile, 'utf8')) as {
    runs: { steps: readonly Step[] };
  };
  return [
    ...jobs.flatMap(([, job]) => job.steps ?? []),
    ...composite.runs.steps,
  ].flatMap((step) => (step.uses === undefined ? [] : [step.uses]));
}

describe('CI workflow', () => {
  it('declares the seven gates in order, with job id equal to job name', () => {
    expect(jobs.map(([id]) => id)).toEqual(GATE_IDS);
    expect(jobs.map(([, job]) => job.name)).toEqual(GATE_IDS);
  });

  it('makes every gate after gate 1 depend on gate-1-install', () => {
    for (const [id, job] of jobs.slice(1)) {
      const needs = [job.needs ?? []].flat();
      expect({ id, needs }).toEqual({ id, needs: ['gate-1-install'] });
    }
  });

  it('keeps every gate blocking and time-boxed', () => {
    for (const [, job] of jobs) {
      expect(job['continue-on-error']).toBeUndefined();
      expect(job['timeout-minutes']).toBe(10);
    }
  });

  it('pins every third-party action to a full commit SHA', () => {
    const uses = allUses().filter((ref) => !ref.startsWith('./'));

    expect(uses.length).toBeGreaterThan(0);
    for (const ref of uses) {
      expect(ref).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
    }
  });

  it('grants read-only contents permission and cancels superseded runs', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' });
    expect(workflow.concurrency).toEqual({
      group: 'ci-${{ github.ref }}',
      'cancel-in-progress': true,
    });
  });

  it('runs on pull requests to main, pushes to other branches and manually', () => {
    expect(workflow.on).toEqual({
      pull_request: { branches: ['main'] },
      push: { 'branches-ignore': ['main'] },
      workflow_dispatch: null,
    });
  });

  it('lists exactly the same gates in the branch protection script', () => {
    const script = readFileSync(
      join(ROOT, 'scripts/apply-branch-protection.sh'),
      'utf8',
    );
    const listed = [...script.matchAll(/gate-\d-[a-z0-9-]+/g)].map((m) => m[0]);

    expect([...new Set(listed)]).toEqual(GATE_IDS);
  });
});
