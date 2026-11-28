import { Injectable } from '@nestjs/common';
import {
  type HealthIndicatorResult,
  HealthIndicatorService,
} from '@nestjs/terminus';
import { CheckReadinessUseCase } from '../../application/check-readiness.use-case';

// Translates the readiness use case into a Terminus indicator. Only the closed failure
// reason is exposed over HTTP, never driver error text (constitution V).
@Injectable()
export class DatabaseHealthIndicator {
  public constructor(
    private readonly checkReadiness: CheckReadinessUseCase,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  public async isHealthy(key = 'database'): Promise<HealthIndicatorResult> {
    const indicator = this.healthIndicatorService.check(key);
    const { database } = await this.checkReadiness.execute();
    return database.status === 'up'
      ? indicator.up({ latencyMs: database.latencyMs })
      : indicator.down({ reason: database.reason });
  }
}
