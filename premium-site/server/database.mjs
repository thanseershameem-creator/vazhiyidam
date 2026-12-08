import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let database;

async function connect() {
  if (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY_DB_URL || process.env.DATABASE_URL) {
    const { getDatabase } = await import('@netlify/database');
    const db = getDatabase(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {});
    return {
      async transaction(work) {
        const client = await db.pool.connect();
        try {
          await client.query('BEGIN');
          await client.query("SET LOCAL statement_timeout = '8s'");
          const result = await work({
            query: async (sql, values = []) => (await client.query(sql, values)).rows,
            lock: ' FOR UPDATE'
          });
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally { client.release(); }
      }
    };
  }
  const { DatabaseSync } = await import('node:sqlite');
  const location = process.env.SQLITE_PATH || path.join(root, '.data', 'orders.sqlite');
  if (location !== ':memory:') await fs.mkdir(path.dirname(location), { recursive: true });
  const db = new DatabaseSync(location);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='members'").get();
  if (!tables) db.exec(await fs.readFile(path.join(root, 'netlify/database/migrations/20261129210000_orders.sql'), 'utf8'));
  let pending = Promise.resolve();
  return {
    transaction(work) {
      const run = pending.then(async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const result = await work({
            query: async (sql, values = []) => {
              const args = [];
              const query = sql.replace(/\$(\d+)/g, (_, index) => { args.push(values[Number(index) - 1]); return '?'; });
              const statement = db.prepare(query);
              if (/^\s*(SELECT|WITH)|\bRETURNING\b/i.test(query)) return statement.all(...args);
              statement.run(...args);
              return [];
            }, lock: ''
          });
          db.exec('COMMIT');
          return result;
        } catch (error) { db.exec('ROLLBACK'); throw error; }
      });
      pending = run.catch(() => {});
      return run;
    }
  };
}
export async function transaction(work) {
  database ||= connect();
  return (await database).transaction(work);
}
