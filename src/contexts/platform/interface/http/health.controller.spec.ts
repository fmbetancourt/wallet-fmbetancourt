import { ServiceUnavailableException } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { Test } from '@nestjs/testing';
import { CheckReadinessUseCase } from '../../application/check-readiness.use-case';
import type { ProbeResult } from '../../application/ports/database-probe.port';
import { DatabaseHealthIndicator } from './database.health-indicator';
import { HealthController } from './health.controller';

// Contract: specs/001-baseline-hardening/contracts/health-api.yaml (LivenessReport, ReadinessReport).
async function createController(
  result: ProbeResult,
): Promise<{ controller: HealthController; ping: jest.Mock }> {
  const ping = jest.fn(() => Promise.resolve(result));
  const moduleRef = await Test.createTestingModule({
    imports: [TerminusModule.forRoot({ logger: false })],
    controllers: [HealthController],
    providers: [
      DatabaseHealthIndicator,
      {
        provide: CheckReadinessUseCase,
        useValue: new CheckReadinessUseCase({ ping }),
      },
    ],
  }).compile();
  return { controller: moduleRef.get(HealthController), ping };
}

describe('HealthController', () => {
  it('live returns ok with empty sections and never probes the database', async () => {
    const { controller, ping } = await createController({
      status: 'down',
      reason: 'unreachable',
    });

    await expect(controller.live()).resolves.toEqual({
      status: 'ok',
      info: {},
      error: {},
      details: {},
    });
    expect(ping).not.toHaveBeenCalled();
  });

  it('ready returns ok with database details when the probe is up', async () => {
    const { controller } = await createController({
      status: 'up',
      latencyMs: 3,
    });

    await expect(controller.ready()).resolves.toEqual({
      status: 'ok',
      info: { database: { status: 'up', latencyMs: 3 } },
      error: {},
      details: { database: { status: 'up', latencyMs: 3 } },
    });
  });

  it('ready fails with 503 and the closed reason when the probe is down', async () => {
    const { controller } = await createController({
      status: 'down',
      reason: 'unreachable',
    });

    const failure = controller.ready();

    await expect(failure).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(failure).rejects.toMatchObject({
      response: {
        status: 'error',
        info: {},
        error: { database: { status: 'down', reason: 'unreachable' } },
        details: { database: { status: 'down', reason: 'unreachable' } },
      },
    });
  });
});
