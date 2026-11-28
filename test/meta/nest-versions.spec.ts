import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Runtime NestJS packages must share one exact 11.x version (spec FR-008, research.md R5).
const ROOT = join(__dirname, '..', '..');
const RUNTIME_PACKAGES = [
  '@nestjs/common',
  '@nestjs/core',
  '@nestjs/platform-express',
  '@nestjs/testing',
] as const;
const EXACT_SEMVER = /^\d+\.\d+\.\d+$/;

interface PackageJson {
  readonly version?: string;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}

function readJson(path: string): PackageJson {
  return JSON.parse(readFileSync(path, 'utf8')) as PackageJson;
}

const manifest = readJson(join(ROOT, 'package.json'));

function declaredVersion(name: string): string | undefined {
  return manifest.dependencies?.[name] ?? manifest.devDependencies?.[name];
}

describe('NestJS version pin', () => {
  const declared = RUNTIME_PACKAGES.map((name) => declaredVersion(name));

  it('declares every runtime package with an exact semver (no range operator)', () => {
    for (const version of declared) {
      expect(version).toMatch(EXACT_SEMVER);
    }
  });

  it('declares one identical version on the 11.x major', () => {
    const unique = new Set(declared);

    expect(unique.size).toBe(1);
    expect(declared[0]?.split('.')[0]).toBe('11');
  });

  it.each(RUNTIME_PACKAGES)('installs %s at the declared version', (name) => {
    const installed = readJson(
      join(ROOT, 'node_modules', name, 'package.json'),
    ).version;

    expect(installed).toBe(declaredVersion(name));
  });
});
