import { ConfigValidationError, loadConfig } from './env.schema';

const VALID_URI = 'mongodb://localhost:27017/wallet?directConnection=true';

describe('loadConfig', () => {
  it('applies defaults when only the required variable is set', () => {
    const config = loadConfig({ MONGODB_URI: VALID_URI });

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 3000,
      mongodbUri: VALID_URI,
      healthDbTimeoutMs: 1000,
    });
  });

  it('parses every variable when all are provided', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      PORT: '8080',
      MONGODB_URI: 'mongodb+srv://cluster.example.net/wallet',
      HEALTH_DB_TIMEOUT_MS: '250',
    });

    expect(config).toEqual({
      nodeEnv: 'production',
      port: 8080,
      mongodbUri: 'mongodb+srv://cluster.example.net/wallet',
      healthDbTimeoutMs: 250,
    });
  });

  it('returns a frozen object', () => {
    const config = loadConfig({ MONGODB_URI: VALID_URI });

    expect(Object.isFrozen(config)).toBe(true);
  });

  it('requires MONGODB_URI', () => {
    expect(() => loadConfig({})).toThrow(ConfigValidationError);
  });

  it.each([
    ['NODE_ENV', { NODE_ENV: 'staging' }],
    ['PORT', { PORT: '0' }],
    ['PORT', { PORT: '65536' }],
    ['PORT', { PORT: '3000.5' }],
    ['MONGODB_URI', { MONGODB_URI: 'postgres://localhost/wallet' }],
    ['HEALTH_DB_TIMEOUT_MS', { HEALTH_DB_TIMEOUT_MS: '99' }],
    ['HEALTH_DB_TIMEOUT_MS', { HEALTH_DB_TIMEOUT_MS: '10001' }],
  ])('rejects an invalid %s', (key, overrides) => {
    const env = { MONGODB_URI: VALID_URI, ...overrides };

    const error = captureError(() => loadConfig(env));

    expect(error.issues.map((issue) => issue.key)).toContain(key);
  });

  it('accepts the boundary values of each numeric range', () => {
    expect(() =>
      loadConfig({
        MONGODB_URI: VALID_URI,
        PORT: '1',
        HEALTH_DB_TIMEOUT_MS: '100',
      }),
    ).not.toThrow();
    expect(() =>
      loadConfig({
        MONGODB_URI: VALID_URI,
        PORT: '65535',
        HEALTH_DB_TIMEOUT_MS: '10000',
      }),
    ).not.toThrow();
  });

  it('reports key names and reasons but never the provided values', () => {
    const secretUri = 'postgres://admin:s3cr3t-password@db.internal/wallet';

    const error = captureError(() =>
      loadConfig({ MONGODB_URI: secretUri, PORT: 'not-a-port' }),
    );

    expect(error.message).toContain('MONGODB_URI');
    expect(error.message).toContain('PORT');
    expect(error.message).not.toContain('s3cr3t-password');
    expect(error.message).not.toContain('not-a-port');
    for (const issue of error.issues) {
      expect(issue.reason).not.toContain('s3cr3t-password');
      expect(issue.reason).not.toContain('not-a-port');
    }
  });
});

function captureError(fn: () => unknown): ConfigValidationError {
  try {
    fn();
  } catch (error: unknown) {
    if (error instanceof ConfigValidationError) {
      return error;
    }
    throw error;
  }
  throw new Error('Expected loadConfig to throw ConfigValidationError');
}
