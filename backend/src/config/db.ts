import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;
type Pool = pg.Pool;

// Allow mock pool injection for testing (set by mock-setup.ts via --import)
declare global {
  var __MOCK_POOL__: Pool | undefined;
}

const pool: Pool = globalThis.__MOCK_POOL__ ?? new Pool({
  connectionString: env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err: Error) => {
  console.error('Unexpected error on idle client', err);
  process.exit(-1);
});

export { pool };

type PoolClient = pg.PoolClient;

export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export { pg };