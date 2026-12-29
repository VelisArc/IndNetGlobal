import { ConflictException } from '@nestjs/common';
import type { EntityManager, Repository } from 'typeorm';
import type { Subscription } from './entities/subscription.entity';

// The production database is PostgreSQL. A transaction-scoped advisory lock
// survives multiple app processes, protects the first checkout for a tenant
// even before a subscription row exists, and is released on commit/rollback
// (including connection failure). A contending request must retry rather than
// create another payable order. SQLite is the local, single-process dev/test
// backend only, so a process-wide lock is sufficient there.
const sqliteCheckoutLocks = new Set<string>();

export async function withSubscriptionCheckoutLock<T>(
  repo: Repository<Subscription>,
  organizationId: string,
  operation: (manager?: EntityManager) => Promise<T>,
): Promise<T> {
  const type = repo.manager.connection.options.type;
  const conflict = () => new ConflictException('A subscription checkout is being created. Please retry shortly.');
  if (type === 'postgres') {
    return repo.manager.transaction(async manager => {
      const rows = await manager.query(
        'SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired',
        [`subscription-checkout:${organizationId}`],
      );
      if (rows[0]?.acquired !== true) throw conflict();
      // The callback stores gateway order + pending subscription with this
      // manager. Its result is not returned to the payer until commit succeeds.
      return operation(manager);
    });
  }
  if (type !== 'better-sqlite3' && type !== 'sqlite')
    throw new Error('Unsupported subscription checkout database');
  if (sqliteCheckoutLocks.has(organizationId)) throw conflict();
  sqliteCheckoutLocks.add(organizationId);
  try { return await operation(); }
  finally { sqliteCheckoutLocks.delete(organizationId); }
}
