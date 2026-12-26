import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import { ApiKey } from '../auth/entities/api-key.entity';
import { AuditService } from '../audit/audit.service';
import { requireUuid } from '../utils/validation.util';
import { IntegrationSubscription } from './entities/integration-subscription.entity';
import { IntegrationDelivery } from './entities/integration-delivery.entity';
import { INTEGRATION_TOPICS, IntegrationTopic, isIntegrationTopic } from './integration-events.policy';

const MAX_ATTEMPTS = 10;
const retryDelay = (attempt: number) => Math.min(3600000, 5000 * 2 ** Math.max(0, attempt - 1));
const DELIVERY_STATES = ['pending', 'leased', 'retrying', 'failed', 'acknowledged'] as const;

@Injectable()
export class IntegrationDeliveryService {
  constructor(private readonly db: DataSource, private readonly audit: AuditService) {}

  private async lock(manager: EntityManager, org: string, key: string) {
    if (this.db.options.type === 'postgres')
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['integration-delivery:' + org + ':' + key]);
  }

  private async eligibleKey(manager: EntityManager, org: string, keyId: string, topic: IntegrationTopic) {
    const key = await manager.getRepository(ApiKey).findOneBy({ id: keyId, organization_id: org, key_scope: 'workspace' });
    return key && !key.revoked_at && !key.disabled_at && (!key.expires_at || +new Date(key.expires_at) > Date.now()) &&
      key.scopes?.includes('integrations:write') && key.scopes.includes(INTEGRATION_TOPICS[topic].scope) ? key : null;
  }

  async configuration(org: string, page = 1, keyPage = 1, limit = 50) {
    if (!org) throw new ForbiddenException('Workspace required');
    if (![page, keyPage, limit].every(Number.isInteger) || page < 1 || keyPage < 1 ||
        page > 1000000 || keyPage > 1000000 || limit < 1 || limit > 100)
      throw new BadRequestException('Invalid configuration pagination');
    const [subscriptions, subscriptionCount] = await this.db.getRepository(IntegrationSubscription).findAndCount({
      where: { organization_id: org }, order: { created_at: 'DESC', id: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    const [keys, keyCount] = await this.db.getRepository(ApiKey).createQueryBuilder('k')
      .where('k.organization_id = :org AND k.key_scope = :scope', { org, scope: 'workspace' })
      .andWhere('k.revoked_at IS NULL AND k.disabled_at IS NULL AND (k.expires_at IS NULL OR k.expires_at > :now)', { now: new Date() })
      .andWhere('k.scopes LIKE :permission', { permission: '%"integrations:write"%' })
      .orderBy('k.created_at', 'DESC').addOrderBy('k.id', 'DESC')
      .skip((keyPage - 1) * limit).take(limit).getManyAndCount();
    const linkedKeys = subscriptions.length ? await this.db.getRepository(ApiKey).find({
      where: { organization_id: org, id: In([...new Set(subscriptions.map(s => s.api_key_id))]) },
      select: { id: true, name: true },
    }) : [];
    const keyNames = new Map(linkedKeys.map(k => [k.id, k.name]));
    const stats = subscriptions.length ? await this.db.getRepository(IntegrationDelivery).createQueryBuilder('d')
      .select('d.subscription_id', 'subscription_id')
      .addSelect('SUM(CASE WHEN d.acknowledged_at IS NULL AND d.dead_lettered_at IS NULL THEN 1 ELSE 0 END)', 'pending')
      .addSelect('SUM(CASE WHEN d.dead_lettered_at IS NOT NULL THEN 1 ELSE 0 END)', 'dead_lettered')
      .addSelect('MIN(CASE WHEN d.acknowledged_at IS NULL AND d.dead_lettered_at IS NULL THEN d.occurred_at ELSE NULL END)', 'oldest_pending')
      .where('d.organization_id = :org AND d.subscription_id IN (:...ids)', { org, ids: subscriptions.map(s => s.id) })
      .groupBy('d.subscription_id').getRawMany() : [];
    const byId = new Map<string, any>(stats.map(s => [s.subscription_id, s] as [string, any]));
    return { subscriptions: subscriptions.map(s => ({ ...s, key_name: keyNames.get(s.api_key_id) || null,
      pending: Number(byId.get(s.id)?.pending || 0),
      dead_lettered: Number(byId.get(s.id)?.dead_lettered || 0),
      oldest_pending: byId.get(s.id)?.oldest_pending || null })),
      topics: Object.entries(INTEGRATION_TOPICS).map(([topic, p]) => ({ topic, scope: p.scope })),
      keys: keys.map(k => ({ id: k.id, name: k.name, scopes: k.scopes })), limit,
      subscriptionPage: { page, total: subscriptionCount, totalPages: Math.max(1, Math.ceil(subscriptionCount / limit)) },
      keyPage: { page: keyPage, total: keyCount, totalPages: Math.max(1, Math.ceil(keyCount / limit)) },
      truncated: page * limit < subscriptionCount || keyPage * limit < keyCount };
  }

  async subscribe(org: string, actor: string, keyId: string, topic: unknown) {
    requireUuid(keyId, 'api_key_id');
    if (!org || !actor || !isIntegrationTopic(topic)) throw new BadRequestException('Invalid subscription');
    return this.db.transaction(async manager => {
      await this.lock(manager, org, keyId);
      if (!await this.eligibleKey(manager, org, keyId, topic))
        throw new BadRequestException('An active workspace key with the required scopes is required');
      const repo = manager.getRepository(IntegrationSubscription);
      const existing = await repo.findOneBy({ organization_id: org, api_key_id: keyId, topic });
      if (existing?.enabled) return existing;
      if (existing) throw new ConflictException('Resume the existing subscription');
      const row = await repo.save(repo.create({ organization_id: org, api_key_id: keyId, topic, enabled: true, created_by: actor }));
      await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'integration.subscription_created',
        resource_type: 'integration_subscription', resource_id: row.id }, manager);
      return row;
    });
  }

  async setEnabled(org: string, actor: string, id: string, enabled: unknown) {
    requireUuid(id, 'subscription_id');
    if (!org || !actor || typeof enabled !== 'boolean') throw new BadRequestException('Invalid subscription update');
    return this.db.transaction(async manager => {
      const repo = manager.getRepository(IntegrationSubscription);
      let row = await repo.findOneBy({ id, organization_id: org });
      if (!row) throw new NotFoundException('Subscription not found');
      await this.lock(manager, org, row.api_key_id);
      row = await repo.findOneByOrFail({ id, organization_id: org });
      if (enabled && !await this.eligibleKey(manager, org, row.api_key_id, row.topic))
        throw new ConflictException('The linked key is inactive or lacks required scopes');
      if (row.enabled === enabled) return row;
      row.enabled = enabled;
      await repo.save(row);
      await this.audit.log({ organization_id: org, actor_user_id: actor,
        action: enabled ? 'integration.subscription_resumed' : 'integration.subscription_paused',
        resource_type: 'integration_subscription', resource_id: id }, manager);
      return row;
    });
  }

  async claim(org: string, keyId: string, limit: number) {
    if (!org || !keyId) throw new ForbiddenException('Workspace integration key required');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new BadRequestException('Invalid batch size');
    return this.db.transaction(async manager => {
      await this.lock(manager, org, keyId);
      const subscriptions = await manager.getRepository(IntegrationSubscription).findBy({ organization_id: org, api_key_id: keyId, enabled: true });
      const topics: IntegrationTopic[] = [];
      for (const sub of subscriptions)
        if (await this.eligibleKey(manager, org, keyId, sub.topic)) topics.push(sub.topic);
      if (!topics.length) return { lease_token: null, lease_until: null, events: [] };
      const now = new Date();
      const repo = manager.getRepository(IntegrationDelivery);
      const rows = await repo.createQueryBuilder('d')
        .where('d.organization_id = :org AND d.api_key_id = :key', { org, key: keyId })
        .andWhere('d.topic IN (:...topics)', { topics })
        .andWhere('d.acknowledged_at IS NULL AND d.dead_lettered_at IS NULL AND d.available_at <= :now', { now })
        .andWhere('(d.lease_until IS NULL OR d.lease_until <= :now)', { now })
        .orderBy('d.created_at', 'ASC').addOrderBy('d.id', 'ASC').limit(limit).getMany();
      if (!rows.length) return { lease_token: null, lease_until: null, events: [] };
      const token = randomUUID(), until = new Date(now.getTime() + 60000);
      for (const row of rows) {
        if (row.attempts >= MAX_ATTEMPTS) {
          row.dead_lettered_at = now; row.lease_token = null; row.lease_until = null;
        } else {
          row.lease_token = token; row.lease_until = until; row.attempts++;
        }
      }
      await repo.save(rows);
      const leased = rows.filter(row => !row.dead_lettered_at);
      return { lease_token: leased.length ? token : null, lease_until: leased.length ? until : null, events: leased.map(row => ({
        id: row.id, event_id: row.audit_event_id, topic: row.topic, action: row.action,
        resource_type: row.resource_type, resource_id: row.resource_id, occurred_at: row.occurred_at, attempt: row.attempts,
      })) };
    });
  }

  async settle(org: string, keyId: string, token: string, ids: unknown, outcome: unknown) {
    requireUuid(token, 'lease_token');
    if (!org || !keyId) throw new ForbiddenException('Workspace integration key required');
    if (!Array.isArray(ids) || !ids.length || ids.length > 100 || new Set(ids).size !== ids.length ||
        (outcome !== 'acknowledge' && outcome !== 'retry')) throw new BadRequestException('Invalid delivery settlement');
    for (const id of ids) requireUuid(id, 'delivery_id');
    return this.db.transaction(async manager => {
      await this.lock(manager, org, keyId);
      const repo = manager.getRepository(IntegrationDelivery);
      const rows = await repo.findBy({ id: In(ids), organization_id: org, api_key_id: keyId });
      if (rows.length !== ids.length || rows.some(row => row.lease_token !== token ||
          (!row.acknowledged_at && (!row.lease_until || +new Date(row.lease_until) <= Date.now())) ||
          (row.acknowledged_at && outcome !== 'acknowledge')))
        throw new ConflictException('Delivery lease expired or does not belong to this key');
      const now = new Date();
      for (const row of rows) {
        if (row.acknowledged_at) continue;
        if (outcome === 'acknowledge') row.acknowledged_at = now;
        else {
          row.lease_token = null; row.lease_until = null;
          if (row.attempts >= MAX_ATTEMPTS) row.dead_lettered_at = now;
          else row.available_at = new Date(now.getTime() + retryDelay(row.attempts));
        }
      }
      await repo.save(rows);
      return { settled: rows.length };
    });
  }

  async requeue(org: string, actor: string, id: string, deliveryIds?: unknown) {
    requireUuid(id, 'subscription_id');
    if (!org || !actor) throw new ForbiddenException('Workspace administrator required');
    if (deliveryIds !== undefined) {
      if (!Array.isArray(deliveryIds) || !deliveryIds.length || deliveryIds.length > 1000 ||
          new Set(deliveryIds).size !== deliveryIds.length)
        throw new BadRequestException('Provide 1 to 1000 unique delivery IDs');
      for (const deliveryId of deliveryIds) requireUuid(deliveryId, 'delivery_id');
    }
    return this.db.transaction(async manager => {
      const subscription = await manager.getRepository(IntegrationSubscription).findOneBy({ id, organization_id: org });
      if (!subscription) throw new NotFoundException('Subscription not found');
      await this.lock(manager, org, subscription.api_key_id);
      if (!await this.eligibleKey(manager, org, subscription.api_key_id, subscription.topic))
        throw new ConflictException('The linked key is inactive or lacks required scopes');
      const repo = manager.getRepository(IntegrationDelivery);
      const query = repo.createQueryBuilder('d').where('d.organization_id = :org AND d.subscription_id = :id', { org, id })
        .andWhere('d.dead_lettered_at IS NOT NULL AND d.acknowledged_at IS NULL');
      if (Array.isArray(deliveryIds)) query.andWhere('d.id IN (:...deliveryIds)', { deliveryIds });
      const rows = await query.orderBy('d.created_at', 'ASC').addOrderBy('d.id', 'ASC').limit(1000).getMany();
      if (Array.isArray(deliveryIds) && rows.length !== deliveryIds.length)
        throw new ConflictException('One or more deliveries are not failed in this subscription');
      if (!rows.length) return { requeued: 0 };
      await repo.update({ id: In(rows.map(row => row.id)) }, {
        attempts: 0, dead_lettered_at: null, lease_token: null, lease_until: null, available_at: new Date(),
      });
      await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'integration.deliveries_requeued',
        resource_type: 'integration_subscription', resource_id: id,
        metadata: { count: rows.length, ...(Array.isArray(deliveryIds) ? { delivery_ids: deliveryIds } : {}) } }, manager);
      return { requeued: rows.length };
    });
  }

  async history(org: string, id: string, page: number, limit: number, state?: string) {
    requireUuid(id, 'subscription_id');
    if (!org || !Number.isInteger(page) || page < 1 || page > 1000000 ||
        !Number.isInteger(limit) || limit < 1 || limit > 100 ||
        (state !== undefined && !DELIVERY_STATES.includes(state as typeof DELIVERY_STATES[number])))
      throw new BadRequestException('Invalid delivery history query');
    const subscription = await this.db.getRepository(IntegrationSubscription).findOneBy({ id, organization_id: org });
    if (!subscription) throw new NotFoundException('Subscription not found');
    const now = new Date();
    const query = this.db.getRepository(IntegrationDelivery).createQueryBuilder('d')
      .where('d.organization_id = :org AND d.subscription_id = :id', { org, id });
    if (state === 'acknowledged') query.andWhere('d.acknowledged_at IS NOT NULL');
    if (state === 'failed') query.andWhere('d.acknowledged_at IS NULL AND d.dead_lettered_at IS NOT NULL');
    if (state === 'leased' || state === 'retrying' || state === 'pending') {
      query.andWhere('d.acknowledged_at IS NULL AND d.dead_lettered_at IS NULL');
      if (state === 'leased') query.andWhere('d.lease_until > :now', { now });
      else {
        query.andWhere('(d.lease_until IS NULL OR d.lease_until <= :now)', { now });
        query.andWhere(state === 'retrying' ? 'd.available_at > :now' : 'd.available_at <= :now', { now });
      }
    }
    const [rows, total] = await query.orderBy('d.created_at', 'DESC').addOrderBy('d.id', 'DESC')
      .skip((page - 1) * limit).take(limit).getManyAndCount();
    return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)),
      items: rows.map(row => ({ id: row.id, event_id: row.audit_event_id, topic: row.topic,
        action: row.action, resource_type: row.resource_type, resource_id: row.resource_id,
        occurred_at: row.occurred_at, attempts: row.attempts, available_at: row.available_at,
        acknowledged_at: row.acknowledged_at, dead_lettered_at: row.dead_lettered_at,
        state: row.acknowledged_at ? 'acknowledged' : row.dead_lettered_at ? 'failed' :
          row.lease_until && +new Date(row.lease_until) > +now ? 'leased' :
          +new Date(row.available_at) > +now ? 'retrying' : 'pending' })) };
  }
}
