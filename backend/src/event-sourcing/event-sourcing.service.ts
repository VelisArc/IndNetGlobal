import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThanOrEqual, In } from 'typeorm';

import {
  StoredEvent,
  AggregateSnapshot,
  ProjectionState,
  ReplayJob,
} from './entities';
import {
  EventStoreStatus,
  SnapshotStatus,
  ProjectionStatus,
  ReplayStatus,
  ReplayDirection,
  StoredEvent as StoredEventType,
  Snapshot as SnapshotType,
  ReplayJob as ReplayJobType,
  TemporalQuery,
} from './event-sourcing-enums';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { NotificationsService } from '../notifications/services/notification.service';

const SNAPSHOT_INTERVAL = 50;

export interface AppendEventDto {
  stream_id: string;
  event_type: string;
  event_name: string;
  payload: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  user_id?: string;
  correlation_id?: string;
  causation_id?: string;
}

export interface StreamEventsQuery {
  stream_id?: string;
  event_type?: string;
  from_version?: number;
  to_version?: number;
  as_of?: Date;
  page?: number;
  limit?: number;
}

export interface SnapshotDto {
  stream_id: string;
  aggregate_type: string;
  aggregate_id: string;
  state: Record<string, unknown>;
}

export interface RebuildProjectionDto {
  projection_key: string;
  from_version?: number;
}

export interface ReplayEventsDto {
  stream_id?: string;
  aggregate_type?: string;
  from_version: number;
  to_version: number;
  direction?: ReplayDirection;
}

export interface EventStreamView {
  stream_id: string;
  aggregate_type: string;
  aggregate_id: string;
  version: number;
  event_count: number;
  events: StoredEventType[];
  snapshot?: SnapshotType;
}

@Injectable()
export class EventSourcingService {
  private readonly logger = new Logger(EventSourcingService.name);

  constructor(
    @InjectRepository(StoredEvent)
    private readonly eventRepo: Repository<StoredEvent>,
    @InjectRepository(AggregateSnapshot)
    private readonly snapshotRepo: Repository<AggregateSnapshot>,
    @InjectRepository(ProjectionState)
    private readonly projectionRepo: Repository<ProjectionState>,
    @InjectRepository(ReplayJob)
    private readonly replayRepo: Repository<ReplayJob>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationService: NotificationsService,
  ) {}

  // ==================== APPEND EVENT ====================

  async appendEvent(
    organizationId: string,
    dto: AppendEventDto,
    actorId?: string,
  ): Promise<StoredEventType> {
    await this.orgRepo.findOneByOrFail({ id: organizationId });

    const current = await this.eventRepo.findOne({
      where: { organization_id: organizationId, stream_id: dto.stream_id },
      order: { stream_version: 'DESC' },
    });

    const nextVersion = current ? current.stream_version + 1 : 1;

    const event = this.eventRepo.create({
      organization_id: organizationId,
      stream_id: dto.stream_id,
      stream_version: nextVersion,
      event_type: dto.event_type,
      event_name: dto.event_name,
      payload: dto.payload,
      metadata: dto.metadata ?? {},
      user_id: actorId,
      correlation_id: dto.correlation_id,
      causation_id: dto.causation_id,
      occurred_at: new Date(),
    });

    const saved = await this.eventRepo.save(event);

    // Auto-snapshot every N events
    if (nextVersion % SNAPSHOT_INTERVAL === 0) {
      const rawSnapshotState = dto.metadata?.snapshot_state;
      const snapshotState: Record<string, unknown> =
        rawSnapshotState && typeof rawSnapshotState === 'object' && !Array.isArray(rawSnapshotState)
          ? (rawSnapshotState as Record<string, unknown>)
          : {};
      await this.createSnapshot(organizationId, {
        stream_id: dto.stream_id,
        aggregate_type:
          typeof dto.metadata?.aggregate_type === 'string'
            ? dto.metadata.aggregate_type
            : 'unknown',
        aggregate_id:
          typeof dto.metadata?.aggregate_id === 'string'
            ? dto.metadata.aggregate_id
            : dto.stream_id,
        state: snapshotState,
      });
    }

    await this.domainEventsService.emit({
      organization_id: organizationId,
      event_type: 'event.appended',
      data: { streamId: dto.stream_id, version: nextVersion, eventType: dto.event_type },
    });

    this.logActivity(organizationId, actorId, 'event.appended', `Event appended to stream ${dto.stream_id} v${nextVersion}`, dto.stream_id);

    return saved;
  }

  // ==================== QUERY STREAM ====================

  async getStream(
    organizationId: string,
    query: StreamEventsQuery,
  ): Promise<EventStreamView> {
    const { stream_id, event_type, from_version, to_version, as_of, page = 1, limit = 100 } = query;

    if (!stream_id) throw new BadRequestException('stream_id is required');

    const qb = this.eventRepo.createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere('e.stream_id = :stream_id', { stream_id });

    if (event_type) qb.andWhere('e.event_type = :event_type', { event_type });
    if (from_version !== undefined) qb.andWhere('e.stream_version >= :from_version', { from_version });
    if (to_version !== undefined) qb.andWhere('e.stream_version <= :to_version', { to_version });
    if (as_of) qb.andWhere('e.occurred_at <= :as_of', { as_of });

    qb.orderBy('e.stream_version', 'ASC');
    qb.skip((page - 1) * limit).take(limit);

    const [events, total] = await qb.getManyAndCount();

    const snapshot = await this.snapshotRepo.findOne({
      where: { organization_id: organizationId, stream_id },
      order: { stream_version: 'DESC' },
    });

    return {
      stream_id,
      aggregate_type: snapshot?.aggregate_type ?? 'unknown',
      aggregate_id: snapshot?.aggregate_id ?? stream_id,
      version: events.length ? events[events.length - 1].stream_version : 0,
      event_count: total,
      events,
      snapshot: snapshot || undefined,
    };
  }

  // ==================== SNAPSHOT ====================

  async createSnapshot(organizationId: string, dto: SnapshotDto, actorId?: string): Promise<SnapshotType> {
    const existing = await this.snapshotRepo.findOne({
      where: { organization_id: organizationId, stream_id: dto.stream_id },
      order: { stream_version: 'DESC' },
    });

    const nextVersion = (existing?.stream_version ?? 0) + 1;

    const snapshot = this.snapshotRepo.create({
      organization_id: organizationId,
      stream_id: dto.stream_id,
      stream_version: nextVersion,
      aggregate_type: dto.aggregate_type,
      aggregate_id: dto.aggregate_id,
      state: dto.state,
      status: SnapshotStatus.COMPLETED,
    });

    const saved = await this.snapshotRepo.save(snapshot);
    this.logActivity(organizationId, actorId, 'snapshot.created', `Snapshot created for stream ${dto.stream_id} v${nextVersion}`, dto.stream_id);
    return saved;
  }

  async listSnapshots(organizationId: string, stream_id?: string): Promise<SnapshotType[]> {
    const qb = this.snapshotRepo.createQueryBuilder('s').where('s.organization_id = :organizationId', { organizationId });
    if (stream_id) qb.andWhere('s.stream_id = :stream_id', { stream_id });
    qb.orderBy('s.created_at', 'DESC');
    return qb.getMany();
  }

  // ==================== PROJECTIONS ====================

  async registerProjection(organizationId: string, definition: any): Promise<ProjectionState> {
    const existing = await this.projectionRepo.findOne({
      where: { organization_id: organizationId, key: definition.key },
    });

    const projection = this.projectionRepo.create({
      organization_id: organizationId,
      key: definition.key,
      name: definition.name ?? definition.key,
      aggregate_type: definition.aggregate_type,
      processed_up_to_version: 0,
      event_count: 0,
      status: ProjectionStatus.IDLE,
    });

    const saved = existing ? await this.projectionRepo.save({ ...existing, ...projection }) : await this.projectionRepo.save(projection);
    return saved;
  }

  async listProjections(organizationId: string): Promise<ProjectionState[]> {
    return this.projectionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async rebuildProjection(organizationId: string, dto: RebuildProjectionDto, actorId?: string): Promise<ProjectionState> {
    const projection = await this.projectionRepo.findOne({
      where: { organization_id: organizationId, key: dto.projection_key },
    });
    if (!projection) throw new NotFoundException('Projection not found');

    projection.status = ProjectionStatus.RUNNING;
    await this.projectionRepo.save(projection);

    try {
      const events = await this.eventRepo.find({
        where: {
          organization_id: organizationId,
          ...(dto.from_version !== undefined ? { stream_version: MoreThan(dto.from_version) } : {}),
        },
        order: { stream_version: 'ASC' },
        take: 10000,
      });

      projection.processed_up_to_version = events.length ? events[events.length - 1].stream_version : projection.processed_up_to_version;
      projection.event_count = (projection.event_count ?? 0) + events.length;
      projection.status = ProjectionStatus.COMPLETED;
      projection.rebuilt_at = new Date();
      projection.last_error = null;
      await this.projectionRepo.save(projection);

      await this.domainEventsService.emit({
        organization_id: organizationId,
        event_type: 'projection.rebuilt',
        data: { projectionKey: dto.projection_key, eventsProcessed: events.length },
      });

      return projection;
    } catch (err) {
      projection.status = ProjectionStatus.FAILED;
      projection.last_error = err.message;
      await this.projectionRepo.save(projection);
      throw err;
    }
  }

  // ==================== REPLAY ====================

  async createReplay(organizationId: string, dto: ReplayEventsDto, actorId?: string): Promise<ReplayJobType> {
    const replay = this.replayRepo.create({
      organization_id: organizationId,
      stream_id: dto.stream_id,
      aggregate_type: dto.aggregate_type,
      from_version: dto.from_version,
      to_version: dto.to_version,
      direction: dto.direction ?? ReplayDirection.FORWARD,
      status: ReplayStatus.PENDING,
      events_processed: 0,
      events_failed: 0,
    });

    const saved = await this.replayRepo.save(replay);
    this.logActivity(organizationId, actorId, 'replay.created', `Replay job created`, saved.id);
    return saved;
  }

  async listReplays(organizationId: string): Promise<ReplayJobType[]> {
    return this.replayRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async executeReplay(replayId: string, organizationId: string, actorId?: string): Promise<ReplayJobType> {
    const replay = await this.replayRepo.findOneBy({ id: replayId, organization_id: organizationId });
    if (!replay) throw new NotFoundException('Replay job not found');

    replay.status = ReplayStatus.RUNNING;
    replay.started_at = new Date();
    await this.replayRepo.save(replay);

    try {
      const qb = this.eventRepo.createQueryBuilder('e')
        .where('e.organization_id = :organizationId', { organizationId })
        .andWhere('e.stream_version >= :from_version', { from_version: replay.from_version })
        .andWhere('e.stream_version <= :to_version', { to_version: replay.to_version });

      if (replay.stream_id) qb.andWhere('e.stream_id = :stream_id', { stream_id: replay.stream_id });
      if (replay.aggregate_type) qb.andWhere('e.aggregate_type = :aggregate_type', { aggregate_type: replay.aggregate_type });

      qb.orderBy(
        'e.stream_version',
        replay.direction === ReplayDirection.FORWARD ? 'ASC' : 'DESC',
      );

      const events = await qb.getMany();

      replay.events_processed = events.length;
      replay.events_failed = 0;
      replay.status = ReplayStatus.COMPLETED;
      replay.completed_at = new Date();
      await this.replayRepo.save(replay);

      await this.domainEventsService.emit({
        organization_id: organizationId,
        event_type: 'replay.completed',
        data: { replayId, eventsProcessed: events.length },
      });

      return replay;
    } catch (err) {
      replay.status = ReplayStatus.FAILED;
      replay.error = { message: err.message };
      replay.completed_at = new Date();
      await this.replayRepo.save(replay);
      throw err;
    }
  }

  // ==================== TEMPORAL QUERY ====================

  async temporalQuery(organizationId: string, query: TemporalQuery): Promise<{ data: StoredEventType[]; total: number; page: number; limit: number }> {
    const { stream_id, aggregate_type, event_type, as_of, from_version, to_version, page = 1, limit = 50 } = query;

    const qb = this.eventRepo.createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });

    if (stream_id) qb.andWhere('e.stream_id = :stream_id', { stream_id });
    if (event_type) qb.andWhere('e.event_type = :event_type', { event_type });
    if (from_version !== undefined) qb.andWhere('e.stream_version >= :from_version', { from_version });
    if (to_version !== undefined) qb.andWhere('e.stream_version <= :to_version', { to_version });
    if (as_of) qb.andWhere('e.occurred_at <= :as_of', { as_of });

    // aggregate_type isn't on StoredEvent directly; filter post-hoc via metadata would need join — skip server-side for now
    qb.orderBy('e.occurred_at', 'DESC');
    qb.skip((page - 1) * limit).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async reconstructState(organizationId: string, stream_id: string, as_of?: Date): Promise<{ version: number; state: Record<string, unknown>; events: StoredEventType[] }> {
    const events = await this.eventRepo.find({
      where: { organization_id: organizationId, stream_id },
      order: { stream_version: 'ASC' },
    });

    const filtered = as_of
      ? events.filter((e) => e.occurred_at <= as_of)
      : events;

    const state: Record<string, unknown> = {};
    for (const event of filtered) {
      // Simple deep merge of event payload into state
      Object.assign(state, event.payload || {});
    }

    const last = filtered[filtered.length - 1];
    return {
      version: last ? last.stream_version : 0,
      state,
      events: filtered,
    };
  }

  // ==================== SUMMARY ====================

  async getSummary(organizationId: string): Promise<{
    totalEvents: number;
    totalStreams: number;
    totalSnapshots: number;
    totalProjections: number;
    totalReplays: number;
    eventsByType: Record<string, number>;
    recentActivity: StoredEventType[];
  }> {
    const events = await this.eventRepo.find({ where: { organization_id: organizationId }, order: { occurred_at: 'DESC' }, take: 1000 });
    const snapshots = await this.snapshotRepo.find({ where: { organization_id: organizationId } });
    const projections = await this.projectionRepo.find({ where: { organization_id: organizationId } });
    const replays = await this.replayRepo.find({ where: { organization_id: organizationId } });

    const eventsByType: Record<string, number> = {};
    for (const e of events) {
      eventsByType[e.event_type] = (eventsByType[e.event_type] ?? 0) + 1;
    }

    const streams = new Set(events.map((e) => e.stream_id));

    return {
      totalEvents: events.length,
      totalStreams: streams.size,
      totalSnapshots: snapshots.length,
      totalProjections: projections.length,
      totalReplays: replays.length,
      eventsByType,
      recentActivity: events.slice(0, 20),
    };
  }

  // ==================== PRIVATE ====================

  private logActivity(organizationId: string, userId: string | undefined, action: string, description: string, resourceId: string): void {
    this.activityService?.record?.({
      organization_id: organizationId,
      actor_user_id: userId,
      action,
      description,
      resource_type: 'event',
      resource_id: resourceId,
      metadata: { module: 'event-sourcing' },
    } as any);
  }
}
