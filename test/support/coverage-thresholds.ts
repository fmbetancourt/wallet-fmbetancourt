import { globSync } from 'node:fs';

// Builds Jest coverage thresholds (research.md R7). Jest fails with "coverage data not found"
// when a threshold glob matches no collected file, so each layer threshold is added only once
// the layer holds at least one collectable source file.

interface Threshold {
  readonly lines?: number;
  readonly branches?: number;
  readonly functions?: number;
  readonly statements?: number;
}

export const GLOBAL_THRESHOLD: Threshold = {
  lines: 80,
  branches: 80,
  functions: 80,
  statements: 80,
};

export const LAYER_THRESHOLD: Threshold = { lines: 90, branches: 90 };

export const LAYER_GLOBS: readonly string[] = [
  './src/contexts/*/domain/**',
  './src/contexts/*/application/**',
  './src/shared/domain/**',
];

// Must mirror the exclusions in jest.config.mts `collectCoverageFrom`.
const NOT_COLLECTED = [
  '**/*.spec.ts',
  '**/*.module.ts',
  '**/*.tokens.ts',
  '**/ports/**',
];

function hasCollectableFile(rootDir: string, layerGlob: string): boolean {
  const pattern = `${layerGlob.replace(/^\.\//, '')}/*.ts`;
  return globSync(pattern, { cwd: rootDir, exclude: NOT_COLLECTED }).length > 0;
}

export type CoverageThreshold = Record<string, Threshold> & {
  global: Threshold;
};

export function buildCoverageThreshold(rootDir: string): CoverageThreshold {
  const threshold: CoverageThreshold = { global: GLOBAL_THRESHOLD };
  for (const layerGlob of LAYER_GLOBS) {
    if (hasCollectableFile(rootDir, layerGlob)) {
      threshold[layerGlob] = LAYER_THRESHOLD;
    }
  }
  return threshold;
}
