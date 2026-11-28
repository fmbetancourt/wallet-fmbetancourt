import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The Docker image must run the same Node version as local development and CI (spec FR-012).
const ROOT = join(__dirname, '..', '..');

describe('Node version alignment', () => {
  it('uses the .nvmrc version as the Dockerfile NODE_VERSION default', () => {
    const nvmrc = readFileSync(join(ROOT, '.nvmrc'), 'utf8')
      .trim()
      .replace(/^v/, '');
    const dockerfile = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');

    const match = /^ARG NODE_VERSION=(\S+)$/m.exec(dockerfile);

    expect(match?.[1]).toBe(nvmrc);
  });
});
