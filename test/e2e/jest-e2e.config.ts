import type { Config } from 'jest';

// End-to-end tests run serially against a real MongoDB replica set (research.md R8, R11).
const config: Config = {
  displayName: 'e2e',
  rootDir: '../..',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/e2e/**/*.e2e-spec.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }],
  },
  maxWorkers: 1,
};

export default config;
