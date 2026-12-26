import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { requireString } from '../utils/validation.util';
import { CarrierEvent, CarrierIntegration } from './entities/carrier-integration.entity';
import { Shipment } from './entities/shipment.entity';
import { ShipmentService } from './shipment.service';

const statuses = ['pending', 'picked_up', 'in_transit', 'customs', 'out_for_delivery', 'delivered', 'returned', 'lost'];
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const matches = (value: string, expected: string) => {
  const actual = Buffer.from(hash(value), 'hex'), stored = Buffer.from(expected || '', 'hex');
  return actual.length === stored.length && timingSafeEqual(actual, stored);
};

@Injectable()
export class CarrierIntegrationService {
  constructor(private readonly db: DataSource, private readonly shipments: ShipmentService,
    private readonly audit: AuditService) {}

  async list(org: string) {
    if (!org) throw new BadRequestException('Workspace required');
    return this.db.getRepository(CarrierIntegration).find({
      where: { organization_id: org }, order: { created_at: 'DESC' },
    });
  }

  async listEvents(org: string, id: string, page = 1) {
    if (!org || !Number.isSafeInteger(page) || page < 1 || page > 10000)
      throw new BadRequestException('Invalid workspace or page');
    const integration = await this.db.getRepository(CarrierIntegration).findOneBy({ id, organization_id: org });
    if (!integration) throw new NotFoundException('Carrier integration not found');
    const [items, total] = await this.db.getRepository(CarrierEvent).findAndCount({
      where: { organization_id: org, integration_id: id },
      order: { created_at: 'DESC', id: 'DESC' }, skip: (page - 1) * 50, take: 50,
      select: ['id', 'shipment_id', 'event_id', 'status', 'outcome', 'occurred_at', 'created_at'],
    });
    return { items, total, next_page: page * 50 < total ? page + 1 : null };
  }

  async create(org: string, actor: string, carrierInput: unknown) {
    if (!org || !actor) throw new BadRequestException('Workspace and actor required');
    const carrier = requireString(carrierInput, 'carrier', { required: true, max: 100 });
    const secret = randomBytes(32).toString('base64url');
    const record = await this.db.transaction(async manager => {
      const repo = manager.getRepository(CarrierIntegration);
      const saved = await repo.save(repo.create({ organization_id: org, carrier, created_by: actor, secret_hash: hash(secret) }));
      await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'shipment.carrier_integration_created',
        resource_type: 'carrier_integration', resource_id: saved.id, metadata: { carrier } }, manager);
      return saved;
    });
    return { id: record.id, carrier, credential: `${record.id}.${secret}`, created_at: record.created_at };
  }

  async revoke(org: string, actor: string, id: string) {
    if (!org || !actor) throw new BadRequestException('Workspace and actor required');
    return this.db.transaction(async manager => {
      const repo = manager.getRepository(CarrierIntegration);
      const record = await repo.findOne({ where: { id, organization_id: org },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!record) throw new NotFoundException('Carrier integration not found');
      if (!record.revoked_at) {
        record.revoked_at = new Date();
        await repo.update(id, { revoked_at: record.revoked_at });
        await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'shipment.carrier_integration_revoked',
          resource_type: 'carrier_integration', resource_id: id }, manager);
      }
      return { id, revoked_at: record.revoked_at };
    });
  }

  async rotate(org: string, actor: string, id: string, graceHours: unknown = 24) {
    if (!org || !actor) throw new BadRequestException('Workspace and actor required');
    if (typeof graceHours !== 'number' || !Number.isInteger(graceHours) || graceHours < 1 || graceHours > 168)
      throw new BadRequestException('Grace period must be between 1 and 168 hours');
    const secret = randomBytes(32).toString('base64url');
    return this.db.transaction(async manager => {
      const repo = manager.getRepository(CarrierIntegration);
      const prior = await repo.findOne({ where: { id, organization_id: org },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!prior) throw new NotFoundException('Carrier integration not found');
      if (prior.revoked_at || prior.expires_at || await repo.findOneBy({ rotation_parent_id: id }))
        throw new ConflictException('This credential is already retired or rotated');
      const expires = new Date(Date.now() + graceHours * 3600000);
      await repo.update(id, { expires_at: expires });
      const next = await repo.save(repo.create({ organization_id: org, carrier: prior.carrier,
        created_by: actor, secret_hash: hash(secret), rotation_parent_id: id, rotation_root_id: prior.rotation_root_id || id }));
      await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'shipment.carrier_integration_rotated',
        resource_type: 'carrier_integration', resource_id: id,
        metadata: { replacement_id: next.id, expires_at: expires.toISOString() } }, manager);
      return { id: next.id, credential: `${next.id}.${secret}`, previous_expires_at: expires };
    });
  }

  async receive(authorization: string | undefined, input: any) {
    const match = /^Bearer ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/i.exec(authorization || '');
    if (!match) throw new UnauthorizedException('Invalid carrier credential');
    const [, id, secret] = match;
    return this.db.transaction(async manager => {
      const query = manager.getRepository(CarrierIntegration).createQueryBuilder('integration')
        .addSelect('integration.secret_hash').where('integration.id = :id', { id });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const integration = await query.getOne();
      if (!integration || integration.revoked_at || (integration.expires_at && new Date(integration.expires_at).getTime() <= Date.now()) || !matches(secret, integration.secret_hash))
        throw new UnauthorizedException('Invalid carrier credential');
      const integrationId = integration.id;
      // Serialize the rotation family so retries share an event identity.
      const rootId = integration.rotation_root_id || integration.id;
      if (rootId !== integration.id && manager.connection.options.type === 'postgres') {
        await manager.getRepository(CarrierIntegration).findOne({
          where: { id: rootId, organization_id: integration.organization_id },
          lock: { mode: 'pessimistic_write' },
        });
      }
      const family = await manager.getRepository(CarrierIntegration).find({
        where: [{ id: rootId, organization_id: integration.organization_id },
          { rotation_root_id: rootId, organization_id: integration.organization_id }], select: ['id'],
      });
      const eventId = requireString(input?.event_id, 'event_id', { required: true, max: 150 });
      const tracking = requireString(input?.tracking_number, 'tracking_number', { required: true, max: 200 });
      const status = requireString(input?.status, 'status', { required: true, max: 50 });
      if (!statuses.includes(status)) throw new BadRequestException('Invalid shipment status');
      const location = requireString(input?.location, 'location', { max: 300 }) || '';
      const description = requireString(input?.description, 'description', { max: 2000 }) || '';
      let occurredAt: Date | null = null;
      if (input?.occurred_at !== undefined) {
        if (typeof input.occurred_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(input.occurred_at))
          throw new BadRequestException('occurred_at must be a UTC ISO timestamp');
        occurredAt = new Date(input.occurred_at);
        if (!Number.isFinite(occurredAt.getTime()) || occurredAt.getTime() > Date.now() + 300000)
          throw new BadRequestException('Invalid carrier event time');
      }
      const values = [tracking, status, location, description];
      const requestHash = hash(JSON.stringify(occurredAt ? [...values, occurredAt.toISOString()] : values));
      const events = manager.getRepository(CarrierEvent);
      const previous = await events.findOneBy({ integration_id: In(family.map(member => member.id)), event_id: eventId });
      if (previous) {
        if (previous.request_hash !== requestHash) throw new ConflictException('Event ID was used for different data');
        return { shipment_id: previous.shipment_id, status: previous.status, outcome: previous.outcome, duplicate: true };
      }
      const shipmentQuery = manager.getRepository(Shipment).createQueryBuilder('s')
        .where('s.organization_id = :org AND s.carrier = :carrier AND s.tracking_number = :tracking',
          { org: integration.organization_id, carrier: integration.carrier, tracking }).take(2);
      if (manager.connection.options.type === 'postgres') shipmentQuery.setLock('pessimistic_write');
      const shipments = await shipmentQuery.getMany();
      if (shipments.length !== 1) throw new NotFoundException('Shipment not found');
      const current = shipments[0];
      const latestTime = (current.tracking_events || []).reduce((latest, event) =>
        Math.max(latest, new Date(event.timestamp).getTime() || 0), 0);
      const outcome = occurredAt && occurredAt.getTime() < latestTime ? 'stale' : 'applied';
      const shipment = outcome === 'stale' ? current : await this.shipments.updateStatusInTransaction(
        manager, integration.organization_id, current.id, status, location, description, undefined,
        { occurredAt: occurredAt || new Date(), allowForwardJump: true });
      await events.save(events.create({ organization_id: integration.organization_id, integration_id: integrationId,
        shipment_id: shipment.id, event_id: eventId, request_hash: requestHash, status, outcome, occurred_at: occurredAt }));
      await this.audit.log({ organization_id: integration.organization_id, action: 'shipment.carrier_event',
        resource_type: 'shipment', resource_id: shipment.id, metadata: { integration_id: integrationId, event_id: eventId, status, outcome } }, manager);
      return { shipment_id: shipment.id, status, outcome, duplicate: false };
    });
  }
}
