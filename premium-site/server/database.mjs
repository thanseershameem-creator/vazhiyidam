import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const migrationPath = path.join(root, 'netlify', 'database', 'migrations', '20261129210000_orders.sql');
let database;

async function connectNeon() {
  const { Pool } = await import('@neondatabase/serverless');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
  const migration = await fs.readFile(migrationPath, 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(migration);
    await client.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending'");
    await client.query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT');
    await client.query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT');
    await client.query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_signature TEXT');
    await client.query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_verified_at TEXT');
    await client.query('CREATE UNIQUE INDEX IF NOT EXISTS orders_razorpay_order_unique ON orders(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL');
    await client.query('CREATE UNIQUE INDEX IF NOT EXISTS orders_razorpay_payment_unique ON orders(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    await pool.end();
    throw error;
  } finally { client.release(); }

  return {
    async transaction(work) {
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        await connection.query("SET LOCAL statement_timeout = '8s'");
        const result = await work({
          query: async (sql, values = []) => (await connection.query(sql, values)).rows,
          lock: ' FOR UPDATE'
        });
        await connection.query('COMMIT');
        return result;
      } catch (error) {
        await connection.query('ROLLBACK');
        throw error;
      } finally { connection.release(); }
    }
  };
}

async function connectSqlite() {
  const { DatabaseSync } = await import('node:sqlite');
  const location = process.env.SQLITE_PATH || path.join(root, '.data', 'orders.sqlite');
  if (location !== ':memory:') await fs.mkdir(path.dirname(location), { recursive: true });
  const db = new DatabaseSync(location);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  db.exec(await fs.readFile(migrationPath, 'utf8'));
  const columns = new Set(db.prepare('PRAGMA table_info(orders)').all().map(row => row.name));
  for (const [name, definition] of [
    ['payment_status', "TEXT NOT NULL DEFAULT 'pending'"],
    ['razorpay_order_id', 'TEXT'],
    ['razorpay_payment_id', 'TEXT'],
    ['payment_signature', 'TEXT'],
    ['payment_verified_at', 'TEXT']
  ]) if (!columns.has(name)) db.exec('ALTER TABLE orders ADD COLUMN ' + name + ' ' + definition);
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS orders_razorpay_order_unique ON orders(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS orders_razorpay_payment_unique ON orders(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL');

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
            },
            lock: ''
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

async function connect() {
  return process.env.DATABASE_URL ? connectNeon() : connectSqlite();
}

export async function transaction(work) {
  database ||= connect();
  return (await database).transaction(work);
}
