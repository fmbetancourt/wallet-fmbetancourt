import { Logger, type OnModuleDestroy } from '@nestjs/common';
import { type Document, MongoClient, type MongoClientOptions } from 'mongodb';
import type { AppConfig } from '../../../shared/infrastructure/config/env.schema';
import type {
  DatabaseProbePort,
  ProbeFailureReason,
  ProbeResult,
} from '../application/ports/database-probe.port';

// The subset of MongoClient the probe needs; lets unit tests supply a fake client.
export interface MongoPingClient {
  db(): { command(command: Document): Promise<Document> };
  close(): Promise<void>;
}

export type MongoPingClientFactory = (
  uri: string,
  options: MongoClientOptions,
) => MongoPingClient;

const defaultClientFactory: MongoPingClientFactory = (uri, options) =>
  new MongoClient(uri, options);

// Driver error names mapped to the closed reason enum (data-model.md ProbeResult.reason).
const REASON_BY_ERROR_NAME: Readonly<Record<string, ProbeFailureReason>> = {
  MongoServerSelectionError: 'unreachable',
  MongoNetworkTimeoutError: 'timeout',
  MongoOperationTimeoutError: 'timeout',
};

export class MongoDatabaseProbe implements DatabaseProbePort, OnModuleDestroy {
  private readonly logger = new Logger(MongoDatabaseProbe.name);
  private client: MongoPingClient | undefined;

  public constructor(
    private readonly config: AppConfig,
    private readonly createClient: MongoPingClientFactory = defaultClientFactory,
  ) {}

  // Hides credentials embedded in connection strings before anything is logged.
  public static redact(text: string): string {
    return text.replace(/(mongodb(?:\+srv)?:\/\/)[^@/\s]+@/g, '$1***@');
  }

  public async ping(): Promise<ProbeResult> {
    const startedAt = performance.now();
    try {
      await this.getClient().db().command({ ping: 1 });
      return {
        status: 'up',
        latencyMs: Math.round(performance.now() - startedAt),
      };
    } catch (error: unknown) {
      const name = error instanceof Error ? error.name : 'UnknownError';
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Database ping failed: ${name}: ${MongoDatabaseProbe.redact(message)}`,
      );
      return { status: 'down', reason: REASON_BY_ERROR_NAME[name] ?? 'error' };
    }
  }

  public async onModuleDestroy(): Promise<void> {
    const client = this.client;
    this.client = undefined;
    await client?.close();
  }

  private getClient(): MongoPingClient {
    // The driver connects lazily on the first command, so readiness can recover after an
    // outage without restarting the process.
    this.client ??= this.createClient(this.config.mongodbUri, {
      serverSelectionTimeoutMS: this.config.healthDbTimeoutMs,
      connectTimeoutMS: this.config.healthDbTimeoutMs,
      socketTimeoutMS: this.config.healthDbTimeoutMs,
    });
    return this.client;
  }
}
