import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DataSource } from 'typeorm';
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

  async receive(authorization: string | undefined, input: any) {
    const match = /^Bearer ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/i.exec(authorization || '');
    if (!match) throw new UnauthorizedException('Invalid carrier credential');
    const [, id, secret] = match;
    return this.db.transaction(async manager => {
      const query = manager.getRepository(CarrierIntegration).createQueryBuilder('integration')
        .addSelect('integration.secret_hash').where('integration.id = :id', { id });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const integration = await query.getOne();
      if (!integration || integration.revoked_at || !matches(secret, integration.secret_hash))
        throw new UnauthorizedException('Invalid carrier credential');
      const integrationId = integration.id;
      const eventId = requireString(input?.event_id, 'event_id', { required: true, max: 150 });
      const tracking = requireString(input?.tracking_number, 'tracking_number', { required: true, max: 200 });
      const status = requireString(input?.status, 'status', { required: true, max: 50 });
      if (!statuses.includes(status)) throw new BadRequestException('Invalid shipment status');
      const location = requireString(input?.location, 'location', { max: 300 }) || '';
      const description = requireString(input?.description, 'description', { max: 2000 }) || '';
      const requestHash = hash(JSON.stringify([tracking, status, location, description]));
      const events = manager.getRepository(CarrierEvent);
      const previous = await events.findOneBy({ integration_id: integrationId, event_id: eventId });
      if (previous) {
        if (previous.request_hash !== requestHash) throw new ConflictException('Event ID was used for different data');
        return { shipment_id: previous.shipment_id, status: previous.status, duplicate: true };
      }
      const shipments = await manager.getRepository(Shipment).find({
        where: { organization_id: integration.organization_id, carrier: integration.carrier, tracking_number: tracking }, take: 2,
      });
      if (shipments.length !== 1) throw new NotFoundException('Shipment not found');
      const shipment = await this.shipments.updateStatusInTransaction(manager, integration.organization_id,
        shipments[0].id, status, location, description);
      await events.save(events.create({ organization_id: integration.organization_id, integration_id: integrationId,
        shipment_id: shipment.id, event_id: eventId, request_hash: requestHash, status }));
      await this.audit.log({ organization_id: integration.organization_id, action: 'shipment.carrier_event',
        resource_type: 'shipment', resource_id: shipment.id, metadata: { integration_id: integrationId, event_id: eventId, status } }, manager);
      return { shipment_id: shipment.id, status, duplicate: false };
    });
  }
}
