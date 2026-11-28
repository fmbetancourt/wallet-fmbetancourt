import { z } from 'zod';

// Runtime configuration contract: specs/001-baseline-hardening/contracts/configuration.md.
// Custom messages never interpolate the received value, because values may be secrets.
const integerInRange = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d+$/, { error: 'must be an integer' })
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, { error: `must be >= ${String(min)}` })
        .max(max, { error: `must be <= ${String(max)}` }),
    );

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'], {
      error: 'must be one of development, test, production',
    })
    .default('development'),
  PORT: integerInRange(1, 65535).default(3000),
  MONGODB_URI: z
    .string({ error: 'is required' })
    .regex(/^mongodb(\+srv)?:\/\//, {
      error: 'must use the mongodb:// or mongodb+srv:// scheme',
    }),
  HEALTH_DB_TIMEOUT_MS: integerInRange(100, 10000).default(1000),
});

export interface AppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly port: number;
  readonly mongodbUri: string;
  readonly healthDbTimeoutMs: number;
}

export interface ConfigIssue {
  readonly key: string;
  readonly reason: string;
}

export class ConfigValidationError extends Error {
  public readonly issues: readonly ConfigIssue[];

  public constructor(issues: readonly ConfigIssue[]) {
    super(
      `Invalid configuration: ${issues.map((issue) => `${issue.key} ${issue.reason}`).join('; ')}`,
    );
    this.name = 'ConfigValidationError';
    this.issues = issues;
  }
}

export type RawEnv = Readonly<Record<string, string | undefined>>;

export function loadConfig(env: RawEnv): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new ConfigValidationError(
      result.error.issues.map((issue) => ({
        key: issue.path.map(String).join('.'),
        reason: issue.message,
      })),
    );
  }
  const parsed = result.data;
  return Object.freeze({
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    mongodbUri: parsed.MONGODB_URI,
    healthDbTimeoutMs: parsed.HEALTH_DB_TIMEOUT_MS,
  });
}
