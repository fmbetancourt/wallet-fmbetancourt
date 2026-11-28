import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';

// Validates security/audit-exceptions.json rules (data-model.md §2) through the real CLI.
// The script is native ESM run by Node's type stripping, so it executes as a child process.
const ROOT = join(__dirname, '..', '..');
const SCRIPT = join(ROOT, 'scripts', 'check-audit-exceptions.ts');
const TODAY = '2026-11-27';

interface Exception {
  id?: unknown;
  package?: unknown;
  severity?: unknown;
  reason?: unknown;
  owner?: unknown;
  createdAt?: unknown;
  expiresAt?: unknown;
  issue?: unknown;
}

const VALID: Exception = {
  id: 'GHSA-abcd-1234-wxyz',
  package: 'example-lib',
  severity: 'high',
  reason: 'Only reachable through a dev-only CLI path we never invoke.',
  owner: 'fmbetancourt',
  createdAt: '2026-11-20',
  expiresAt: '2027-01-15',
  issue: 'https://github.com/fmbetancourt/wallet-fmbetancourt/issues/1',
};

describe('check-audit-exceptions', () => {
  let dir: string;
  let workspaceFile: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'audit-exceptions-'));
    workspaceFile = join(dir, 'pnpm-workspace.yaml');
    writeFileSync(workspaceFile, "allowBuilds:\n  '@parcel/watcher': false\n");
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function run(content: unknown): { status: number | null; stderr: string } {
    const file = join(dir, 'audit-exceptions.json');
    writeFileSync(file, JSON.stringify(content));
    const result = spawnSync(
      process.execPath,
      [
        SCRIPT,
        '--file',
        file,
        '--workspace',
        workspaceFile,
        '--today',
        TODAY,
        '--skip-audit',
      ],
      { cwd: ROOT, encoding: 'utf8' },
    );
    return { status: result.status, stderr: result.stderr };
  }

  function ignoredGhsas(): unknown {
    const workspace = parse(readFileSync(workspaceFile, 'utf8')) as {
      auditConfig?: { ignoreGhsas?: unknown };
      allowBuilds?: unknown;
    };
    expect(workspace.allowBuilds).toEqual({ '@parcel/watcher': false });
    return workspace.auditConfig?.ignoreGhsas;
  }

  it('accepts an empty exception list and leaves no ignore list', () => {
    expect(run({ version: 1, exceptions: [] }).status).toBe(0);
    expect(ignoredGhsas()).toBeUndefined();
  });

  it('mirrors active exceptions into auditConfig.ignoreGhsas', () => {
    expect(run({ version: 1, exceptions: [VALID] }).status).toBe(0);
    expect(ignoredGhsas()).toEqual(['GHSA-abcd-1234-wxyz']);
  });

  it('accepts an exception without the optional issue link', () => {
    const withoutIssue: Exception = { ...VALID };
    delete withoutIssue.issue;

    expect(run({ version: 1, exceptions: [withoutIssue] }).status).toBe(0);
  });

  it.each<[string, unknown]>([
    ['version', { version: 2, exceptions: [] }],
    ['id', { version: 1, exceptions: [{ ...VALID, id: 'CVE-2026-0001' }] }],
    [
      'severity',
      { version: 1, exceptions: [{ ...VALID, severity: 'moderate' }] },
    ],
    ['reason', { version: 1, exceptions: [{ ...VALID, reason: 'too short' }] }],
    [
      'owner',
      { version: 1, exceptions: [{ ...VALID, owner: '@not a handle' }] },
    ],
    [
      'createdAt',
      { version: 1, exceptions: [{ ...VALID, createdAt: '20/11/2026' }] },
    ],
    [
      'expiresAt',
      { version: 1, exceptions: [{ ...VALID, expiresAt: '2026-02-30' }] },
    ],
    ['issue', { version: 1, exceptions: [{ ...VALID, issue: 'not-a-url' }] }],
    ['package', { version: 1, exceptions: [{ ...VALID, package: '' }] }],
  ])('rejects an invalid %s', (field, content) => {
    const result = run(content);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(field);
  });

  it('rejects expiresAt that is not after createdAt', () => {
    const result = run({
      version: 1,
      exceptions: [
        { ...VALID, createdAt: '2026-11-20', expiresAt: '2026-11-20' },
      ],
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('expiresAt');
  });

  it('rejects an exception lasting more than 90 days', () => {
    const result = run({
      version: 1,
      exceptions: [
        { ...VALID, createdAt: '2026-11-20', expiresAt: '2027-02-19' },
      ],
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('90 days');
  });

  it('accepts an exception lasting exactly 90 days', () => {
    const result = run({
      version: 1,
      exceptions: [
        { ...VALID, createdAt: '2026-11-20', expiresAt: '2027-02-18' },
      ],
    });

    expect(result.status).toBe(0);
  });

  it('fails on an expired exception', () => {
    const result = run({
      version: 1,
      exceptions: [
        { ...VALID, createdAt: '2026-10-01', expiresAt: '2026-11-26' },
      ],
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('expired');
  });

  it('rejects duplicate ids', () => {
    const result = run({ version: 1, exceptions: [VALID, VALID] });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('duplicate');
  });
});
