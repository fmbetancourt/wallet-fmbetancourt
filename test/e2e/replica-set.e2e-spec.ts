import { MongoClient } from 'mongodb';
import { E2E_MONGODB_URI } from './support/e2e-config';

// A standalone mongod rejects multi-document transactions; this proves the local and CI
// topology is a replica set (spec FR-022, SC-007).
const DATABASE = 'wallet_e2e_transactions';

describe('MongoDB replica set (e2e)', () => {
  const client = new MongoClient(E2E_MONGODB_URI);

  afterAll(async () => {
    await client.db(DATABASE).dropDatabase();
    await client.close();
  });

  it('commits a multi-document transaction across two collections', async () => {
    const db = client.db(DATABASE);
    const marker = `tx-${String(Date.now())}`;
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        await db.collection('ledger').insertOne({ marker }, { session });
        await db.collection('audit').insertOne({ marker }, { session });
      });
    } finally {
      await session.endSession();
    }

    await expect(
      db.collection('ledger').countDocuments({ marker }),
    ).resolves.toBe(1);
    await expect(
      db.collection('audit').countDocuments({ marker }),
    ).resolves.toBe(1);
  });
});
