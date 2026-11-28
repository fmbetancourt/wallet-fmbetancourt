import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import Ajv2020, { type ValidateFunction } from 'ajv/dist/2020';
import request from 'supertest';
import type { App } from 'supertest/types';
import { parse } from 'yaml';
import { AppModule } from '../../src/app.module';
import { DATABASE_PROBE } from '../../src/contexts/platform/application/ports/database-probe.port';
import { MongoDatabaseProbe } from '../../src/contexts/platform/infrastructure/mongo-database-probe.adapter';
import { e2eConfig, UNREACHABLE_MONGODB_URI } from './support/e2e-config';

// Validates live responses against specs/001-baseline-hardening/contracts/health-api.yaml.
const CONTRACT_ID = 'https://wallet-sync.local/contracts/health-api';

interface OpenApiDocument {
  readonly components: { readonly schemas: Readonly<Record<string, unknown>> };
}

function loadValidators(): {
  liveness: ValidateFunction;
  readiness: ValidateFunction;
} {
  const path = join(
    __dirname,
    '../../specs/001-baseline-hardening/contracts/health-api.yaml',
  );
  const document = parse(readFileSync(path, 'utf8')) as OpenApiDocument;
  const ajv = new Ajv2020();
  // `components` is an OpenAPI container, not a JSON Schema keyword.
  ajv.addVocabulary(['components']);
  ajv.addSchema({ $id: CONTRACT_ID, components: document.components });
  const schema = (name: string): ValidateFunction => {
    const validate = ajv.getSchema(
      `${CONTRACT_ID}#/components/schemas/${name}`,
    );
    if (validate === undefined) {
      throw new Error(`Schema ${name} not found in health-api.yaml`);
    }
    return validate;
  };
  return {
    liveness: schema('LivenessReport'),
    readiness: schema('ReadinessReport'),
  };
}

const validators = loadValidators();

function expectValid(validate: ValidateFunction, body: unknown): void {
  const valid = validate(body);
  expect(validate.errors ?? []).toEqual([]);
  expect(valid).toBe(true);
}

async function createApp(
  probeOverride?: MongoDatabaseProbe,
): Promise<INestApplication<App>> {
  let builder = Test.createTestingModule({
    imports: [AppModule.forRoot(e2eConfig())],
  });
  if (probeOverride !== undefined) {
    builder = builder.overrideProvider(DATABASE_PROBE).useValue(probeOverride);
  }
  const app = (await builder.compile()).createNestApplication<
    INestApplication<App>
  >();
  app.useLogger(false);
  await app.init();
  return app;
}

describe('Health API (e2e)', () => {
  describe('with the database reachable', () => {
    let app: INestApplication<App>;

    beforeAll(async () => {
      app = await createApp();
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET /health/live returns 200 and a valid LivenessReport', async () => {
      const response = await request(app.getHttpServer())
        .get('/health/live')
        .expect(200);

      expectValid(validators.liveness, response.body);
    });

    it('GET /health/ready returns 200 with the database up', async () => {
      const response = await request(app.getHttpServer())
        .get('/health/ready')
        .expect(200);

      expectValid(validators.readiness, response.body);
      expect(response.body).toMatchObject({
        status: 'ok',
        details: { database: { status: 'up' } },
      });
    });
  });

  describe('with the database unreachable', () => {
    let app: INestApplication<App>;
    const probe = new MongoDatabaseProbe(
      e2eConfig({
        mongodbUri: UNREACHABLE_MONGODB_URI,
        healthDbTimeoutMs: 100,
      }),
    );

    beforeAll(async () => {
      app = await createApp(probe);
    });

    afterAll(async () => {
      await app.close();
      await probe.onModuleDestroy();
    });

    it('GET /health/ready returns 503 with only the closed reason', async () => {
      const response = await request(app.getHttpServer())
        .get('/health/ready')
        .expect(503);

      expectValid(validators.readiness, response.body);
      expect(response.body).toEqual({
        status: 'error',
        info: {},
        error: { database: { status: 'down', reason: 'unreachable' } },
        details: { database: { status: 'down', reason: 'unreachable' } },
      });
    });

    it('GET /health/live stays 200 during the outage', async () => {
      const response = await request(app.getHttpServer())
        .get('/health/live')
        .expect(200);

      expectValid(validators.liveness, response.body);
    });
  });
});
