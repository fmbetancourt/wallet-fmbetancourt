import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  GLOBAL_THRESHOLD,
  LAYER_GLOBS,
  LAYER_THRESHOLD,
  buildCoverageThreshold,
} from '../support/coverage-thresholds';

describe('buildCoverageThreshold', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'coverage-thresholds-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function touch(relativePath: string): void {
    const file = join(root, relativePath);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '');
  }

  it('returns only the global threshold when every layer is empty', () => {
    touch('src/contexts/platform/domain/.gitkeep');
    touch('src/contexts/platform/application/ports/database-probe.port.ts');
    touch('src/contexts/platform/application/check-readiness.use-case.spec.ts');

    expect(buildCoverageThreshold(root)).toEqual({ global: GLOBAL_THRESHOLD });
  });

  it('adds a layer threshold as soon as the layer has a collectable source file', () => {
    touch('src/contexts/platform/application/check-readiness.use-case.ts');

    expect(buildCoverageThreshold(root)).toEqual({
      global: GLOBAL_THRESHOLD,
      './src/contexts/*/application/**': LAYER_THRESHOLD,
    });
  });

  it('covers every configured layer glob independently', () => {
    touch('src/contexts/sync/domain/movement.ts');
    touch('src/contexts/sync/application/sync-movement.use-case.ts');
    touch('src/shared/domain/money.ts');

    const threshold = buildCoverageThreshold(root);

    for (const glob of LAYER_GLOBS) {
      expect(threshold[glob]).toEqual(LAYER_THRESHOLD);
    }
  });

  it('requires at least 90% lines and branches per layer and 80% globally', () => {
    expect(LAYER_THRESHOLD).toEqual({ lines: 90, branches: 90 });
    expect(GLOBAL_THRESHOLD).toEqual({
      lines: 80,
      branches: 80,
      functions: 80,
      statements: 80,
    });
  });
});
