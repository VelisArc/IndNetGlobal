import { EntityManager, IsNull } from 'typeorm';
import { User } from './entities/user.entity';
import { Session } from '../auth/entities/session.entity';
import { ApiKey } from '../auth/entities/api-key.entity';

export const WORKSPACE_OWNER_ROLES = ['owner', 'super_admin', 'workspace_owner'];

/** Call inside a transaction. Account status and all owned credentials change together. */
export async function setUserLifecycleStatus(manager: EntityManager, userId: string, status: string, role?: string) {
  const postgres = manager.connection.options.type === 'postgres';
  const param = (index: number) => postgres ? `$${index}` : '?';
  const roleChange = role === undefined ? '' : `, role = ${param(2)}`;
  await manager.query(`UPDATE iam_users SET status = ${param(1)}${roleChange},
    credential_version = credential_version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ${param(role === undefined ? 2 : 3)}`,
    role === undefined ? [status, userId] : [status, role, userId]);
  const now = new Date();
  const sessions = await manager.getRepository(Session).update({ user_id: userId, is_active: true }, { is_active: false });
  const keys = await manager.getRepository(ApiKey).update({ owner_user_id: userId, revoked_at: IsNull() }, {
    revoked_at: now, previous_secret_hash: null, previous_valid_until: null,
  });
  return { sessions_revoked: sessions.affected || 0, keys_revoked: keys.affected || 0 };
}

export async function lockLifecycleUser(manager: EntityManager, id: string) {
  const query = manager.getRepository(User).createQueryBuilder('u').where('u.id = :id', { id });
  if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
  return query.getOne();
}
