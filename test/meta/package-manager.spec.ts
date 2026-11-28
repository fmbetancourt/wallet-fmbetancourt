import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// pnpm is the only accepted package manager (spec FR-001, FR-002; research.md R4).
const ROOT = join(__dirname, '..', '..');

interface PackageJson {
  readonly packageManager?: string;
  readonly devEngines?: {
    readonly packageManager?: {
      readonly name?: string;
      readonly onFail?: string;
    };
  };
  readonly scripts?: Readonly<Record<string, string>>;
}

const manifest = JSON.parse(
  readFileSync(join(ROOT, 'package.json'), 'utf8'),
) as PackageJson;

describe('package manager enforcement', () => {
  it('declares pnpm 12 as the package manager', () => {
    expect(manifest.packageManager).toMatch(/^pnpm@12\./);
  });

  it('makes npm fail through devEngines', () => {
    expect(manifest.devEngines?.packageManager).toEqual({
      name: 'pnpm',
      onFail: 'error',
    });
  });

  it('rejects other package managers in preinstall', () => {
    expect(manifest.scripts?.['preinstall']).toBe('node scripts/only-pnpm.cjs');
  });

  it.each(['package-lock.json', 'yarn.lock'])('has no %s', (lockfile) => {
    expect(existsSync(join(ROOT, lockfile))).toBe(false);
  });
});
