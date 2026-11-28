import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

// The Docker image must run the same Node version as local development and CI (spec FR-012).
// .nvmrc is the single source: the Dockerfile default mirrors it for plain `docker compose up`,
// and scripts/compose.sh and CI pass it explicitly as the NODE_VERSION build arg.
const ROOT = join(__dirname, '..', '..');

function read(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf8');
}

describe('Node version alignment', () => {
  const nvmrc = read('.nvmrc').trim().replace(/^v/, '');

  it('uses the .nvmrc version as the Dockerfile NODE_VERSION default', () => {
    const match = /^ARG NODE_VERSION=(\S+)$/m.exec(read('Dockerfile'));

    expect(match?.[1]).toBe(nvmrc);
  });

  it('forwards NODE_VERSION from the environment as the app build arg', () => {
    const compose = parse(read('compose.yaml')) as {
      services: { app: { build: { args?: unknown } } };
    };

    // A bare name forwards the variable only when it is set, keeping the default otherwise.
    expect(compose.services.app.build.args).toEqual(['NODE_VERSION']);
  });

  it('exports NODE_VERSION from .nvmrc in scripts/compose.sh', () => {
    const script = read('scripts/compose.sh');

    expect(script).toMatch(/^NODE_VERSION=.*\.nvmrc/m);
    expect(script).toMatch(/^export NODE_VERSION$/m);
  });

  it('sets NODE_VERSION from .nvmrc before building the image in CI', () => {
    expect(read('.github/workflows/ci.yml')).toMatch(
      /NODE_VERSION=.*\.nvmrc.*GITHUB_ENV/,
    );
  });
});
