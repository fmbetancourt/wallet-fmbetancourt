import type {
  DatabaseProbePort,
  ProbeResult,
} from './ports/database-probe.port';

export interface ReadinessReport {
  readonly ready: boolean;
  readonly database: ProbeResult;
}

// Plain class with no framework imports (data-model.md §3 application-no-infrastructure);
// it is wired in PlatformModule through a factory provider.
export class CheckReadinessUseCase {
  public constructor(private readonly databaseProbe: DatabaseProbePort) {}

  public async execute(): Promise<ReadinessReport> {
    const database = await this.databaseProbe.ping();
    return { ready: database.status === 'up', database };
  }
}
