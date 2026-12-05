import { neon } from '@neondatabase/serverless';
import { attachDatabasePool } from '@vercel/functions';
import pg from 'pg';

export function databaseConfigured() {
  return Boolean(process.env.AIVEN_DATABASE_URL
    ? process.env.AIVEN_DATABASE_CA
    : process.env.DATABASE_URL);
}

export function createDatabase() {
  if (!process.env.AIVEN_DATABASE_URL) {
    return neon(process.env.DATABASE_URL);
  }

  const ca = process.env.AIVEN_DATABASE_CA;
  if (!ca) throw new Error('Aiven requires its PostgreSQL CA certificate.');

  const url = new URL(process.env.AIVEN_DATABASE_URL);
  // node-postgres replaces the TLS options below when the URL supplies its own.
  for (const parameter of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert']) {
    url.searchParams.delete(parameter);
  }
  const pool = new pg.Pool({
    connectionString: url.toString(),
    ssl: { ca, rejectUnauthorized: true },
    max: 2,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 5000,
  });
  pool.on('error', () => console.error('An idle PostgreSQL connection failed.'));
  if (process.env.VERCEL === '1') attachDatabasePool(pool);

  return {
    async query(statement, parameters) {
      const result = await pool.query(statement, parameters);
      return result.rows;
    },
    close: () => pool.end(),
  };
}
