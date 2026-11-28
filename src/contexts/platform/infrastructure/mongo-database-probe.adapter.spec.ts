import type { AppConfig } from '../../../shared/infrastructure/config/env.schema';
import {
  MongoDatabaseProbe,
  type MongoPingClient,
  type MongoPingClientFactory,
} from './mongo-database-probe.adapter';

// Error-path mapping of the adapter (data-model.md ProbeResult.reason; constitution III).
const CONFIG: AppConfig = {
  nodeEnv: 'test',
  port: 3000,
  mongodbUri: 'mongodb://admin:s3cr3t@db.internal:27017/wallet',
  healthDbTimeoutMs: 250,
};

function driverError(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

function fakeFactory(command: jest.Mock): {
  factory: MongoPingClientFactory;
  close: jest.Mock;
  options: unknown[];
} {
  const close = jest.fn(() => Promise.resolve());
  const options: unknown[] = [];
  const client: MongoPingClient = { db: () => ({ command }), close };
  const factory: MongoPingClientFactory = (_uri, clientOptions) => {
    options.push(clientOptions);
    return client;
  };
  return { factory, close, options };
}

describe('MongoDatabaseProbe', () => {
  it('returns up with an integer latency when ping succeeds', async () => {
    const { factory } = fakeFactory(jest.fn(() => Promise.resolve({ ok: 1 })));
    const probe = new MongoDatabaseProbe(CONFIG, factory);

    const result = await probe.ping();

    expect(result.status).toBe('up');
    expect(result.status === 'up' && Number.isInteger(result.latencyMs)).toBe(
      true,
    );
  });

  it('bounds every driver timeout by healthDbTimeoutMs', async () => {
    const { factory, options } = fakeFactory(
      jest.fn(() => Promise.resolve({ ok: 1 })),
    );
    const probe = new MongoDatabaseProbe(CONFIG, factory);

    await probe.ping();

    expect(options).toEqual([
      {
        serverSelectionTimeoutMS: 250,
        connectTimeoutMS: 250,
        socketTimeoutMS: 250,
      },
    ]);
  });

  it.each([
    ['MongoServerSelectionError', 'unreachable'],
    ['MongoNetworkTimeoutError', 'timeout'],
    ['MongoOperationTimeoutError', 'timeout'],
    ['MongoNetworkError', 'error'],
    ['TypeError', 'error'],
  ])('maps %s to "%s"', async (errorName, reason) => {
    const command = jest.fn(() =>
      Promise.reject(driverError(errorName, `failed for ${CONFIG.mongodbUri}`)),
    );
    const probe = new MongoDatabaseProbe(CONFIG, fakeFactory(command).factory);

    await expect(probe.ping()).resolves.toEqual({ status: 'down', reason });
  });

  it('maps a rejection that is not an Error instance to "error"', async () => {
    const command = jest.fn().mockRejectedValue(new Map([['code', 1]]));
    const probe = new MongoDatabaseProbe(CONFIG, fakeFactory(command).factory);

    await expect(probe.ping()).resolves.toEqual({
      status: 'down',
      reason: 'error',
    });
  });

  it('uses the real MongoClient by default and reports an unreachable server', async () => {
    // Port 1 on loopback is closed, so server selection fails within the 100 ms bound.
    const probe = new MongoDatabaseProbe({
      ...CONFIG,
      mongodbUri: 'mongodb://127.0.0.1:1/wallet?directConnection=true',
      healthDbTimeoutMs: 100,
    });

    try {
      await expect(probe.ping()).resolves.toEqual({
        status: 'down',
        reason: 'unreachable',
      });
    } finally {
      await probe.onModuleDestroy();
    }
  });

  it('creates the client lazily once and closes it on module destroy', async () => {
    const { factory, close, options } = fakeFactory(
      jest.fn(() => Promise.resolve({ ok: 1 })),
    );
    const probe = new MongoDatabaseProbe(CONFIG, factory);

    await probe.onModuleDestroy();
    expect(close).not.toHaveBeenCalled();

    await probe.ping();
    await probe.ping();
    await probe.onModuleDestroy();

    expect(options).toHaveLength(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('redacts credentials from logged driver errors', () => {
    expect(
      MongoDatabaseProbe.redact(
        'connect failed for mongodb://admin:s3cr3t@db.internal:27017/wallet',
      ),
    ).toBe('connect failed for mongodb://***@db.internal:27017/wallet');
  });
});
