import type { Config } from 'jest';
import { buildCoverageThreshold } from './test/support/coverage-thresholds.ts';

// Unit test configuration (research.md R8). Loaded by Node's native type stripping as ESM.
// E2E tests use test/e2e/jest-e2e.config.ts.
const config: Config = {
  displayName: 'unit',
  rootDir: '.',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/src/**/*.spec.ts',
    '<rootDir>/test/{meta,architecture,contract}/**/*.spec.ts',
  ],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }],
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/main.ts',
    '!src/**/*.module.ts',
    '!src/**/*.tokens.ts',
    '!src/**/ports/**',
    '!src/**/*.spec.ts',
  ],
  coverageDirectory: '<rootDir>/coverage',
  // Must stay in sync with NOT_COLLECTED in test/support/coverage-thresholds.ts.
  coverageThreshold: buildCoverageThreshold(import.meta.dirname),
};

export default config;
