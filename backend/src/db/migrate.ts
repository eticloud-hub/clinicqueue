import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationDir = path.join(__dirname, 'migrations');

function createPool() {
  return new Pool({
    connectionString: process.env.DATABASE_URL,
  });
}

async function runMigration(filePath: string): Promise<void> {
  const sql = fs.readFileSync(filePath, 'utf-8');

  const pool = createPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log(`Migration completed: ${path.basename(filePath)}`);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(`Migration failed: ${path.basename(filePath)}`, error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

async function runAllMigrations(): Promise<void> {
  const files = fs
    .readdirSync(migrationDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const filePath = path.join(migrationDir, file);
    await runMigration(filePath);
  }
}

const args = process.argv.slice(2);

if (args.includes('down')) {
  console.log('Down migrations not implemented for this initial migration');
  process.exit(1);
} else {
  runAllMigrations()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migrations failed', err);
      process.exit(1);
    });
}

export { runMigration, runAllMigrations };
