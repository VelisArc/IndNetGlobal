import { NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Organization } from '../iam/entities/organization.entity';

/** Serialize quota-consuming writes for a workspace across PostgreSQL instances. */
export function withWorkspaceQuotaLock<T>(
  manager: EntityManager,
  organizationId: string,
  work: (transaction: EntityManager) => Promise<T>,
): Promise<T> {
  return manager.transaction(async transaction => {
    const organization = await transaction.getRepository(Organization).findOne({
      where: { id: organizationId }, select: ['id'],
      ...(transaction.connection.options.type === 'postgres'
        ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!organization) throw new NotFoundException('Workspace not found');
    return work(transaction);
  });
}
