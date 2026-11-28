import {
  type AppConfig,
  loadConfig,
} from '../../../src/shared/infrastructure/config/env.schema';

// E2E tests target the compose replica set unless MONGODB_URI overrides it (CI sets it).
export const E2E_MONGODB_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/wallet_e2e?directConnection=true';

// Closed port on loopback: server selection fails fast and deterministically.
export const UNREACHABLE_MONGODB_URI =
  'mongodb://127.0.0.1:1/wallet_e2e?directConnection=true';

export function e2eConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    ...loadConfig({ NODE_ENV: 'test', MONGODB_URI: E2E_MONGODB_URI }),
    ...overrides,
  };
}
