import { MongoDatabaseProbe } from '../../src/contexts/platform/infrastructure/mongo-database-probe.adapter';
import { describeDatabaseProbeContract } from '../contract/database-probe.contract';
import { e2eConfig, UNREACHABLE_MONGODB_URI } from './support/e2e-config';

// The real adapter honors the same port contract as the in-memory fake (constitution III).
const probes: MongoDatabaseProbe[] = [];

function track(probe: MongoDatabaseProbe): MongoDatabaseProbe {
  probes.push(probe);
  return probe;
}

afterAll(async () => {
  await Promise.all(probes.map((probe) => probe.onModuleDestroy()));
});

describeDatabaseProbeContract('MongoDatabaseProbe', {
  'connected to the replica set': {
    expectedStatus: 'up',
    create: () => track(new MongoDatabaseProbe(e2eConfig())),
  },
  'pointed at a closed port': {
    expectedStatus: 'down',
    create: () =>
      track(
        new MongoDatabaseProbe(
          e2eConfig({
            mongodbUri: UNREACHABLE_MONGODB_URI,
            healthDbTimeoutMs: 100,
          }),
        ),
      ),
  },
});
