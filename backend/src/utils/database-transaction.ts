import { EntityManager } from 'typeorm';

const sqliteQueues = new WeakMap<object, Promise<unknown>>();

/** Serialize transactions on SQLite's single connection; PostgreSQL uses database locks. */
export function coordinatedTransaction<T>(manager: EntityManager, work: (transaction: EntityManager) => Promise<T>): Promise<T> {
  const run = () => manager.transaction(work);
  if (manager.connection.options.type !== 'better-sqlite3') return run();
  const key = manager.connection;
  const result = (sqliteQueues.get(key) || Promise.resolve()).then(run, run);
  sqliteQueues.set(key, result.then(() => undefined, () => undefined));
  return result;
}
