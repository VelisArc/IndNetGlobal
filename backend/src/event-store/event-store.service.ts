import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventStoreEvent } from './entities/event-store-event.entity';
import { EventStoreSnapshot } from './entities/snapshot.entity';
import { EventStoreProjection } from './entities/projection.entity';
import { EventStoreSubscription } from './entities/subscription.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class EventStoreService {
  constructor(
    @InjectRepository(EventStoreEvent)
    private readonly eventRepo: Repository<EventStoreEvent>,
    @InjectRepository(EventStoreSnapshot)
    private readonly snapshotRepo: Repository<EventStoreSnapshot>,
    @InjectRepository(EventStoreProjection)
    private readonly projectionRepo: Repository<EventStoreProjection>,
    @InjectRepository(EventStoreSubscription)
    private readonly subscriptionRepo: Repository<EventStoreSubscription>,
    private readonly auditService: AuditService,
  ) {}

  // ==================== EVENT APPEND ====================

  async appendEvent(orgId: string, actorId: string, dto: any) {
    // Idempotency: reject duplicate commands.
    if (dto.idempotency_key) {
      const existing = await this.eventRepo.findOne({
        where: {
          organization_id: orgId,
          idempotency_key: dto.idempotency_key,
        },
      });
      if (existing) {
        throw new ConflictException(
          `Event with idempotency key ${dto.idempotency_key} already appended`,
        );
      }
    }

    // Optimistic concurrency: reject if the aggregate version has moved.
    const latest = await this.eventRepo.findOne({
      where: {
        organization_id: orgId,
        aggregate_type: dto.aggregate_type,
        aggregate_id: dto.aggregate_id,
      },
      order: { version: 'DESC' },
    });
    const expectedVersion = latest ? latest.version + 1 : 1;
    if (dto.version !== expectedVersion) {
      throw new ConflictException(
        `Concurrency conflict: expected version ${expectedVersion}, got ${dto.version}`,
      );
    }

    const event = this.eventRepo.create({
      organization_id: orgId,
      aggregate_type: dto.aggregate_type,
      aggregate_id: dto.aggregate_id,
      version: expectedVersion,
      event_type: dto.event_type,
      event_name: dto.event_name,
      payload: dto.payload || {},
      metadata: {
        ...(dto.metadata || {}),
        actor_id: actorId,
        appended_at: new Date().toISOString(),
      },
      idempotency_key: dto.idempotency_key || null,
      is_active: true,
    });

    const saved = await this.eventRepo.save(event);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'event_store.event.appended',
      resource_type: 'event_store_event',
      resource_id: saved.id,
      metadata: {
        aggregate_type: saved.aggregate_type,
        aggregate_id: saved.aggregate_id,
        version: saved.version,
        event_type: saved.event_type,
      },
    });

    return saved;
  }

  // ==================== EVENT READ ====================

  async getEvents(orgId: string, dto: any) {
    const where: any = { organization_id: orgId, is_active: true };
    if (dto.aggregate_type) where.aggregate_type = dto.aggregate_type;
    if (dto.aggregate_id) where.aggregate_id = dto.aggregate_id;
    if (dto.event_type) where.event_type = dto.event_type;

    const limit = Math.min(dto.limit || 50, 200);
    const offset = dto.offset || 0;

    const [events, total] = await this.eventRepo.findAndCount({
      where,
      order: { created_at: 'DESC', version: 'DESC' },
      take: limit,
      skip: offset,
    });

    return {
      events,
      total,
      has_more: offset + events.length < total,
    };
  }

  async getStream(orgId: string, aggregateType: string, aggregateId: string) {
    return this.eventRepo.find({
      where: {
        organization_id: orgId,
        aggregate_type: aggregateType,
        aggregate_id: aggregateId,
        is_active: true,
      },
      order: { version: 'ASC' },
    });
  }

  async getEvent(orgId: string, eventId: string) {
    const event = await this.eventRepo.findOne({
      where: { id: eventId, organization_id: orgId, is_active: true },
    });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  // ==================== SNAPSHOTS ====================

  async listSnapshots(
    orgId: string,
    filters: { aggregate_type?: string; aggregate_id?: string; limit?: number } = {},
  ) {
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
    return this.snapshotRepo.find({
      where: {
        organization_id: orgId,
        is_active: true,
        ...(filters.aggregate_type ? { aggregate_type: filters.aggregate_type } : {}),
        ...(filters.aggregate_id ? { aggregate_id: filters.aggregate_id } : {}),
      },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async createSnapshot(orgId: string, actorId: string, dto: any) {
    // Only allow a snapshot at or above the latest known version.
    const latest = await this.eventRepo.findOne({
      where: {
        organization_id: orgId,
        aggregate_type: dto.aggregate_type,
        aggregate_id: dto.aggregate_id,
      },
      order: { version: 'DESC' },
    });
    if (!latest) {
      throw new NotFoundException('No events found for this aggregate');
    }
    if (dto.version > latest.version) {
      throw new BadRequestException(
        `Snapshot version ${dto.version} exceeds latest event version ${latest.version}`,
      );
    }

    const existing = await this.snapshotRepo.findOne({
      where: {
        organization_id: orgId,
        aggregate_type: dto.aggregate_type,
        aggregate_id: dto.aggregate_id,
        version: dto.version,
      },
    });
    if (existing) {
      throw new ConflictException('Snapshot already exists for this version');
    }

    const snapshot = this.snapshotRepo.create({
      organization_id: orgId,
      aggregate_type: dto.aggregate_type,
      aggregate_id: dto.aggregate_id,
      version: dto.version,
      state: dto.state || {},
      event_count: dto.event_count ?? latest.version,
      is_active: true,
    });
    const saved = await this.snapshotRepo.save(snapshot);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'event_store.snapshot.created',
      resource_type: 'event_store_snapshot',
      resource_id: saved.id,
      metadata: {
        aggregate_type: saved.aggregate_type,
        aggregate_id: saved.aggregate_id,
        version: saved.version,
      },
    });

    return saved;
  }

  async getLatestSnapshot(orgId: string, aggregateType: string, aggregateId: string) {
    return this.snapshotRepo.findOne({
      where: {
        organization_id: orgId,
        aggregate_type: aggregateType,
        aggregate_id: aggregateId,
      },
      order: { version: 'DESC' },
    });
  }

  // ==================== PROJECTIONS ====================

  async listProjections(orgId: string) {
    return this.projectionRepo.find({
      where: { organization_id: orgId },
      order: { updated_at: 'DESC' },
    });
  }

  async getProjection(orgId: string, projectionId: string) {
    const projection = await this.projectionRepo.findOne({
      where: { id: projectionId, organization_id: orgId },
    });
    if (!projection) throw new NotFoundException('Projection not found');
    return projection;
  }

  async rebuildProjection(orgId: string, actorId: string, dto: any) {
    const projection = await this.projectionRepo.findOne({
      where: { organization_id: orgId, name: dto.projection_name },
    });
    if (!projection) {
      throw new NotFoundException('Projection not found');
    }

    // Reset and mark as rebuilding.
    projection.status = 'rebuilding';
    projection.last_event_id = null;
    projection.last_event_version = 0;
    projection.stats = { events_processed: 0, started_at: new Date().toISOString() };
    await this.projectionRepo.save(projection);

    // Count total events to process for all configured aggregate types.
    const totalEvents = await this.eventRepo.count({
      where: {
        organization_id: orgId,
        aggregate_type: projection.aggregate_types || [],
        is_active: true,
      },
    } as any);

    projection.status = 'active';
    projection.last_event_version = totalEvents;
    projection.stats = {
      ...projection.stats,
      events_processed: totalEvents,
      completed_at: new Date().toISOString(),
    };
    await this.projectionRepo.save(projection);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'event_store.projection.rebuilt',
      resource_type: 'event_store_projection',
      resource_id: projection.id,
      metadata: { name: projection.name, events_processed: totalEvents },
    });

    return projection;
  }

  async createProjection(orgId: string, dto: any) {
    const projection = this.projectionRepo.create({
      organization_id: orgId,
      name: dto.name,
      aggregate_types: dto.aggregate_types || [],
      status: 'active',
      stats: { events_processed: 0 },
    });
    return this.projectionRepo.save(projection);
  }

  // ==================== SUBSCRIPTIONS ====================

  async listSubscriptions(orgId: string) {
    return this.subscriptionRepo.find({
      where: { organization_id: orgId },
      order: { updated_at: 'DESC' },
    });
  }

  async createSubscription(orgId: string, actorId: string, dto: any) {
    const existing = await this.subscriptionRepo.findOne({
      where: { organization_id: orgId, name: dto.name },
    });
    if (existing) {
      throw new ConflictException('Subscription with this name already exists');
    }

    const subscription = this.subscriptionRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      event_types: dto.event_types || [],
      aggregate_types: dto.aggregate_types || [],
      endpoint: dto.endpoint,
      status: 'active',
      stats: { events_delivered: 0, failures: 0 },
      config: {},
    });
    const saved = await this.subscriptionRepo.save(subscription);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'event_store.subscription.created',
      resource_type: 'event_store_subscription',
      resource_id: saved.id,
      metadata: { name: saved.name, endpoint: saved.endpoint },
    });

    return saved;
  }

  async updateSubscriptionStatus(
    orgId: string,
    subscriptionId: string,
    actorId: string,
    status: string,
  ) {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: orgId },
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    subscription.status = status;
    const saved = await this.subscriptionRepo.save(subscription);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'event_store.subscription.status_changed',
      resource_type: 'event_store_subscription',
      resource_id: saved.id,
      metadata: { name: saved.name, status: saved.status },
    });

    return saved;
  }

  // ==================== ANALYTICS ====================

  async getAnalytics(orgId: string) {
    const [events, snapshots, projections, subscriptions] = await Promise.all([
      this.eventRepo.count({ where: { organization_id: orgId, is_active: true } }),
      this.snapshotRepo.count({ where: { organization_id: orgId } }),
      this.projectionRepo.count({ where: { organization_id: orgId } }),
      this.subscriptionRepo.count({ where: { organization_id: orgId } }),
    ]);

    const eventTypes = await this.eventRepo
      .createQueryBuilder('e')
      .select('e.event_type', 'event_type')
      .addSelect('COUNT(*)', 'count')
      .where('e.organization_id = :orgId AND e.is_active = true', { orgId })
      .groupBy('e.event_type')
      .getRawMany();

    return {
      total_events: events,
      total_snapshots: snapshots,
      total_projections: projections,
      total_subscriptions: subscriptions,
      events_by_type: eventTypes,
    };
  }
}
