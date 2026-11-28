import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityMetadata } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  ProcessModelEntity,
  ProcessModelType,
  ProcessModelStatus,
  ProcessModelGraph,
} from '../entities/process-model.entity';
import {
  ProcessInstanceEntity,
  ProcessInstanceStatus,
} from '../entities/process-instance.entity';
import {
  ProcessVariantEntity,
} from '../entities/process-variant.entity';

interface DiscoverProcessInput {
  organizationId: string;
  name: string;
  type: ProcessModelType;
  description?: string;
  eventLogSource: string;
  caseIdColumn: string;
  activityColumn: string;
  timestampColumn: string;
  resourceColumn?: string;
  filters?: Record<string, any>;
  timeRange?: { from: string; to: string };
  createdBy: string;
}

interface EventLogEntry {
  caseId: string;
  activity: string;
  timestamp: Date;
  resource?: string;
  [key: string]: any;
}

export interface EventLogSourceColumn {
  name: string;
  databaseName: string;
}

export interface EventLogSource {
  id: string;
  name: string;
  columns: EventLogSourceColumn[];
}

const MAX_EVENT_LOG_EVENTS = 50_000;

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);

  constructor(
    @InjectRepository(ProcessModelEntity)
    private readonly modelRepo: Repository<ProcessModelEntity>,
    @InjectRepository(ProcessInstanceEntity)
    private readonly instanceRepo: Repository<ProcessInstanceEntity>,
    @InjectRepository(ProcessVariantEntity)
    private readonly variantRepo: Repository<ProcessVariantEntity>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  listEventLogSources(): EventLogSource[] {
    return this.dataSource.entityMetadatas
      .filter((metadata) => this.getOrganizationColumn(metadata.columns) !== undefined)
      .map((metadata) => ({
        id: metadata.tablePath,
        name: metadata.name,
        columns: metadata.columns
          .filter((column) => !column.isVirtual && !column.isVirtualProperty)
          .map((column) => ({ name: column.propertyPath, databaseName: column.databaseName })),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private getOrganizationColumn(columns: EntityMetadata['columns']) {
    return columns.find((column) =>
      column.databaseName.toLowerCase() === 'organization_id' ||
      column.propertyName === 'organizationId' ||
      column.propertyName === 'organization_id',
    );
  }

  private resolveSourceColumn(
    metadata: EntityMetadata,
    requestedName: string | undefined,
    label: string,
    required = true,
  ) {
    if (!requestedName && !required) return undefined;
    const column = metadata.columns.find((candidate) =>
      candidate.propertyPath === requestedName ||
      candidate.propertyName === requestedName ||
      candidate.databaseName === requestedName,
    );
    if (!column) throw new BadRequestException(`${label} is not a column in the selected event log source`);
    return column;
  }

  private getEventLogSource(sourceName: string): EntityMetadata {
    const metadata = this.dataSource.entityMetadatas.find((candidate) =>
      candidate.tablePath === sourceName ||
      candidate.tableName === sourceName ||
      candidate.name === sourceName,
    );
    if (!metadata) {
      throw new BadRequestException('Select an event log source from the available organization tables');
    }
    if (!this.getOrganizationColumn(metadata.columns)) {
      throw new BadRequestException('The selected event log source is not organization-scoped');
    }
    return metadata;
  }

  private validateDiscoveryConfig(input: DiscoverProcessInput): void {
    const metadata = this.getEventLogSource(input.eventLogSource);
    this.resolveSourceColumn(metadata, input.caseIdColumn, 'Case ID column');
    this.resolveSourceColumn(metadata, input.activityColumn, 'Activity column');
    this.resolveSourceColumn(metadata, input.timestampColumn, 'Timestamp column');
    this.resolveSourceColumn(metadata, input.resourceColumn, 'Resource column', false);

    if (input.filters && (typeof input.filters !== 'object' || Array.isArray(input.filters))) {
      throw new BadRequestException('Event log filters must be an object of column/value pairs');
    }
    if (input.filters && Object.keys(input.filters).length > 20) {
      throw new BadRequestException('A maximum of 20 event log filters is allowed');
    }
    for (const [name, value] of Object.entries(input.filters || {})) {
      this.resolveSourceColumn(metadata, name, `Filter column "${name}"`);
      const isScalar = value === null || ['string', 'number', 'boolean'].includes(typeof value);
      const isScalarArray = Array.isArray(value) && value.length <= 100 && value.every((item) =>
        item === null || ['string', 'number', 'boolean'].includes(typeof item),
      );
      if (!isScalar && !isScalarArray) {
        throw new BadRequestException(`Filter "${name}" must be a scalar or an array of up to 100 scalar values`);
      }
    }

    if (input.timeRange) {
      const from = new Date(input.timeRange.from);
      const to = new Date(input.timeRange.to);
      if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) {
        throw new BadRequestException('Event log time range must contain valid from/to dates in ascending order');
      }
    }
  }

  async discoverProcess(input: DiscoverProcessInput): Promise<ProcessModelEntity> {
    this.validateDiscoveryConfig(input);
    const model = this.modelRepo.create({
      organizationId: input.organizationId,
      name: input.name,
      description: input.description,
      type: input.type,
      status: ProcessModelStatus.DISCOVERING,
      discoveryConfig: {
        eventLogSource: input.eventLogSource,
        caseIdColumn: input.caseIdColumn,
        activityColumn: input.activityColumn,
        timestampColumn: input.timestampColumn,
        resourceColumn: input.resourceColumn,
        filters: input.filters,
        timeRange: input.timeRange,
      },
      createdBy: input.createdBy,
    });

    const saved = await this.modelRepo.save(model);

    // Start async discovery
    void this.runDiscoveryAsync(saved.id).catch((error) => {
      this.logger.error(`Discovery worker failed for model ${saved.id}:`, error);
    });

    return saved;
  }

  private async runDiscoveryAsync(modelId: string): Promise<void> {
    let model: ProcessModelEntity | null = null;
    try {
      model = await this.modelRepo.findOne({ where: { id: modelId } });
      if (!model) return;

      // Extract event log
      const eventLog = await this.extractEventLog(model);

      // Build process graph using Alpha algorithm or Heuristic Miner
      const graph = await this.buildProcessGraph(eventLog);

      // Create instances
      await this.createInstances(model, eventLog);

      // Discover variants
      await this.discoverVariants(model, eventLog);

      // Calculate metrics
      const metrics = await this.calculateMetrics(model, eventLog);

      // Update model
      model.graph = graph;
      model.metrics = metrics;
      model.status = ProcessModelStatus.DISCOVERED;
      await this.modelRepo.save(model);

      this.eventEmitter.emit('process_mining.discovered', { modelId: model.id });
    } catch (error) {
      this.logger.error(`Discovery failed for model ${modelId}:`, error);
      if (model) {
        model.status = ProcessModelStatus.DRAFT;
        await this.modelRepo.save(model);
        this.eventEmitter.emit('process_mining.discovery_failed', {
          modelId,
          error: error instanceof Error ? error.message : 'Unknown discovery error',
        });
      }
    }
  }

  private async extractEventLog(model: ProcessModelEntity): Promise<EventLogEntry[]> {
    const config = model.discoveryConfig;
    const metadata = this.getEventLogSource(config.eventLogSource);
    const organizationColumn = this.getOrganizationColumn(metadata.columns)!;
    const caseColumn = this.resolveSourceColumn(metadata, config.caseIdColumn, 'Case ID column')!;
    const activityColumn = this.resolveSourceColumn(metadata, config.activityColumn, 'Activity column')!;
    const timestampColumn = this.resolveSourceColumn(metadata, config.timestampColumn, 'Timestamp column')!;
    const resourceColumn = this.resolveSourceColumn(metadata, config.resourceColumn, 'Resource column', false);

    const query = this.dataSource
      .createQueryBuilder()
      .select(`event_log.${caseColumn.propertyPath}`, 'caseId')
      .addSelect(`event_log.${activityColumn.propertyPath}`, 'activity')
      .addSelect(`event_log.${timestampColumn.propertyPath}`, 'timestamp')
      .from(metadata.target, 'event_log')
      .where(`event_log.${organizationColumn.propertyPath} = :organizationId`, {
        organizationId: model.organizationId,
      });

    if (resourceColumn) query.addSelect(`event_log.${resourceColumn.propertyPath}`, 'resource');

    for (const [index, [name, value]] of Object.entries(config.filters || {}).entries()) {
      const filterColumn = this.resolveSourceColumn(metadata, name, `Filter column "${name}"`)!;
      const parameter = `eventFilter${index}`;
      if (Array.isArray(value)) {
        if (value.length === 0) {
          query.andWhere('1 = 0');
        } else {
          query.andWhere(`event_log.${filterColumn.propertyPath} IN (:...${parameter})`, { [parameter]: value });
        }
      } else if (value === null) {
        query.andWhere(`event_log.${filterColumn.propertyPath} IS NULL`);
      } else {
        query.andWhere(`event_log.${filterColumn.propertyPath} = :${parameter}`, { [parameter]: value });
      }
    }

    if (config.timeRange) {
      query
        .andWhere(`event_log.${timestampColumn.propertyPath} >= :rangeFrom`, {
          rangeFrom: new Date(config.timeRange.from),
        })
        .andWhere(`event_log.${timestampColumn.propertyPath} <= :rangeTo`, {
          rangeTo: new Date(config.timeRange.to),
        });
    }

    const rows = await query
      .orderBy(`event_log.${timestampColumn.propertyPath}`, 'ASC')
      .take(MAX_EVENT_LOG_EVENTS + 1)
      .getRawMany<{ caseId: unknown; activity: unknown; timestamp: unknown; resource?: unknown }>();

    if (rows.length > MAX_EVENT_LOG_EVENTS) {
      throw new BadRequestException(
        `Event log contains more than ${MAX_EVENT_LOG_EVENTS} rows; add a time range or filters and retry`,
      );
    }
    if (rows.length === 0) {
      throw new BadRequestException('No event log rows matched this organization and filter');
    }

    return rows.map((row, index) => {
      const caseId = String(row.caseId ?? '').trim();
      const activity = String(row.activity ?? '').trim();
      const timestamp = new Date(row.timestamp as string | number | Date);
      if (!caseId || !activity || !Number.isFinite(timestamp.getTime())) {
        throw new BadRequestException(`Event log row ${index + 1} has an empty case/activity or invalid timestamp`);
      }
      return {
        caseId,
        activity,
        timestamp,
        ...(row.resource === null || row.resource === undefined || row.resource === ''
          ? {}
          : { resource: String(row.resource) }),
      };
    });
  }

  private async buildProcessGraph(eventLog: EventLogEntry[]): Promise<ProcessModelGraph> {
    // Simplified Alpha Algorithm implementation
    // Group by case
    const cases = new Map<string, EventLogEntry[]>();
    for (const event of eventLog) {
      if (!cases.has(event.caseId)) cases.set(event.caseId, []);
      cases.get(event.caseId)!.push(event);
    }

    // Sort events within each case by timestamp
    for (const [caseId, events] of cases) {
      events.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    }

    // Extract unique activities
    const activities = new Map<string, { count: number; resources: Set<string> }>();
    for (const event of eventLog) {
      if (!activities.has(event.activity)) {
        activities.set(event.activity, { count: 0, resources: new Set() });
      }
      const act = activities.get(event.activity)!;
      act.count++;
      if (event.resource) act.resources.add(event.resource);
    }

    // Build directly-follows graph
    const directlyFollows = new Map<string, Map<string, number>>();
    for (const [caseId, events] of cases) {
      for (let i = 0; i < events.length - 1; i++) {
        const from = events[i].activity;
        const to = events[i + 1].activity;

        if (!directlyFollows.has(from)) directlyFollows.set(from, new Map());
        const follows = directlyFollows.get(from)!;
        follows.set(to, (follows.get(to) || 0) + 1);
      }
    }

    // Assign IDs by index so punctuation and case differences cannot collide.
    const activityIds = new Map(Array.from(activities.keys(), (activity, index) => [activity, `act_${index + 1}`]));
    const starts = new Set<string>();
    const ends = new Set<string>();
    for (const events of cases.values()) {
      if (events.length) {
        starts.add(events[0].activity);
        ends.add(events[events.length - 1].activity);
      }
    }

    // Convert to graph format
    const nodes = Array.from(activities.entries()).map(([activity, data], index) => ({
      id: activityIds.get(activity)!,
      label: activity,
      type: (starts.has(activity) ? 'start' : ends.has(activity) ? 'end' : 'activity') as ProcessModelGraph['nodes'][number]['type'],
      position: { x: index * 200, y: 100 },
      metadata: { frequency: data.count, resources: Array.from(data.resources) },
    }));

    const edges = Array.from(directlyFollows.entries()).flatMap(([from, targets]) =>
      Array.from(targets.entries()).map(([to, count]) => ({
        id: `edge_${activityIds.get(from)}_${activityIds.get(to)}`,
        source: activityIds.get(from)!,
        target: activityIds.get(to)!,
        label: count.toString(),
        probability: count / activities.get(from)!.count,
        metadata: { frequency: count },
      }))
    );

    return { nodes, edges };
  }

  private async createInstances(model: ProcessModelEntity, eventLog: EventLogEntry[]): Promise<void> {
    const cases = new Map<string, EventLogEntry[]>();
    for (const event of eventLog) {
      if (!cases.has(event.caseId)) cases.set(event.caseId, []);
      cases.get(event.caseId)!.push(event);
    }

    const instances: ProcessInstanceEntity[] = [];

    for (const [caseId, events] of cases) {
      events.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

      const startTime = events[0].timestamp;
      const endTime = events[events.length - 1].timestamp;
      const durationSeconds = (endTime.getTime() - startTime.getTime()) / 1000;

      const timeline = {
        startTime,
        endTime,
        currentActivity: events[events.length - 1].activity,
        activities: events.map((e, index) => ({
          activityId: `act_${e.activity.replace(/\s+/g, '_').toLowerCase()}`,
          activityName: e.activity,
          startTime: e.timestamp,
          endTime: events[index + 1]?.timestamp || e.timestamp,
          duration: events[index + 1] ? (events[index + 1].timestamp.getTime() - e.timestamp.getTime()) / 1000 : 0,
          resource: e.resource,
          status: index === events.length - 1 ? 'in_progress' as const : 'completed' as const,
        })),
      };

      const instance = this.instanceRepo.create({
        processModelId: model.id,
        caseId,
        status: endTime < new Date() ? ProcessInstanceStatus.COMPLETED : ProcessInstanceStatus.RUNNING,
        attributes: this.extractAttributes(events),
        timeline,
        startTime,
        endTime: endTime < new Date() ? endTime : null,
        durationSeconds,
      });

      instances.push(instance);
    }

    if (instances.length > 0) {
      await this.instanceRepo.save(instances);
    }
  }

  private extractAttributes(events: EventLogEntry[]): any {
    const firstEvent = events[0];
    return {
      channel: firstEvent.channel,
      region: firstEvent.region,
      customerSegment: firstEvent.customer_segment,
      productCategory: firstEvent.product_category,
      supplierId: firstEvent.supplier_id,
      warehouseId: firstEvent.warehouse_id,
      customAttributes: {},
    };
  }

  private async discoverVariants(model: ProcessModelEntity, eventLog: EventLogEntry[]): Promise<void> {
    const cases = new Map<string, EventLogEntry[]>();
    for (const event of eventLog) {
      if (!cases.has(event.caseId)) cases.set(event.caseId, []);
      cases.get(event.caseId)!.push(event);
    }

    // Group cases by activity sequence (variant)
    const variantMap = new Map<string, { cases: string[]; path: any }>();

    for (const [caseId, events] of cases) {
      events.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      const sequence = events.map(e => e.activity).join('>');

      if (!variantMap.has(sequence)) {
        variantMap.set(sequence, {
          cases: [],
          path: {
            activities: events.map((e, i) => ({ activityId: e.activity, activityName: e.activity, sequence: i }))
          }
        });
      }
      variantMap.get(sequence)!.cases.push(caseId);
    }

    const totalCases = cases.size;
    const variants: ProcessVariantEntity[] = [];

    let variantIndex = 0;
    for (const [sequence, data] of variantMap) {
      const frequency = data.cases.length;
      const percentage = (frequency / totalCases) * 100;

      // Calculate variant metrics
      const durations = data.cases.map(caseId => {
        const events = cases.get(caseId)!;
        return (events[events.length - 1].timestamp.getTime() - events[0].timestamp.getTime()) / 1000;
      });

      const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
      const sortedDurations = [...durations].sort((a, b) => a - b);
      const medianDuration = sortedDurations[Math.floor(sortedDurations.length / 2)];
      const minDuration = Math.min(...durations);
      const maxDuration = Math.max(...durations);

      const variant = this.variantRepo.create({
        processModelId: model.id,
        name: `Variant ${++variantIndex}`,
        description: `Sequence: ${sequence}`,
        path: data.path,
        metrics: {
          frequency,
          percentage,
          avgDuration,
          medianDuration,
          minDuration,
          maxDuration,
          stdDevDuration: this.calculateStdDev(durations),
          automationRate: 0,
          complianceRate: 100,
          reworkRate: 0,
          slaBreachRate: 0,
        },
        characteristics: {
          isHappyPath: variantIndex === 1,
          hasRework: sequence.includes('>') && new Set(sequence.split('>')).size < sequence.split('>').length,
          hasEscalation: false,
          hasAutomation: false,
          hasManualIntervention: true,
          uniqueActivities: Array.from(new Set(sequence.split('>'))),
          decisionPoints: 0,
          parallelBranches: 0,
          loops: 0,
        },
        isHappyPath: variantIndex === 1,
        isCompliant: true,
        createdBy: model.createdBy,
      });

      variants.push(variant);
    }

    if (variants.length > 0) {
      await this.variantRepo.save(variants);
    }
  }

  private calculateStdDev(values: number[]): number {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  private async calculateMetrics(model: ProcessModelEntity, eventLog: EventLogEntry[]): Promise<any> {
    const cases = new Map<string, EventLogEntry[]>();
    for (const event of eventLog) {
      if (!cases.has(event.caseId)) cases.set(event.caseId, []);
      cases.get(event.caseId)!.push(event);
    }

    const totalInstances = cases.size;
    const completedCases = Array.from(cases.values()).filter((events) => {
      const lastEvent = events[events.length - 1];
      return lastEvent.timestamp.getTime() < Date.now();
    }).length;
    const activeInstances = totalInstances - completedCases;

    const durations = Array.from(cases.values()).map(events => {
      const sorted = events.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      return (sorted[sorted.length - 1].timestamp.getTime() - sorted[0].timestamp.getTime()) / 1000;
    });

    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length || 0;
    const sortedDurations = [...durations].sort((a, b) => a - b);
    const medianDuration = sortedDurations[Math.floor(sortedDurations.length / 2)] || 0;
    const minDuration = Math.min(...durations) || 0;
    const maxDuration = Math.max(...durations) || 0;

    // Calculate throughput (cases per day)
    const timeRange = eventLog.reduce((range, e) => {
      const t = e.timestamp.getTime();
      return { min: Math.min(range.min, t), max: Math.max(range.max, t) };
    }, { min: Infinity, max: -Infinity });
    const days = (timeRange.max - timeRange.min) / 86400000;
    const throughput = days > 0 ? totalInstances / days : 0;

    return {
      totalInstances,
      activeInstances,
      completedInstances: completedCases,
      avgDuration,
      medianDuration,
      minDuration,
      maxDuration,
      throughput,
      automationRate: 0,
      complianceRate: 100,
      reworkRate: 0,
      bottleneckActivities: [],
    };
  }

  // Public API
  async getModel(organizationId: string, modelId: string): Promise<ProcessModelEntity> {
    const model = await this.modelRepo.findOne({
      where: { id: modelId, organizationId },
      relations: ['instances', 'variants'],
    });
    if (!model) throw new NotFoundException('Process model not found');
    return model;
  }

  async publishModel(organizationId: string, modelId: string, userId: string): Promise<ProcessModelEntity> {
    const model = await this.getModel(organizationId, modelId);
    if (
      model.status !== ProcessModelStatus.DISCOVERED &&
      model.status !== ProcessModelStatus.VALIDATED &&
      model.status !== ProcessModelStatus.PUBLISHED
    ) {
      throw new BadRequestException('Only discovered or validated process models can be published');
    }
    model.status = ProcessModelStatus.PUBLISHED;
    model.publishedAt = model.publishedAt || new Date();
    model.updatedBy = userId;
    return this.modelRepo.save(model);
  }

  async archiveModel(organizationId: string, modelId: string, userId: string): Promise<ProcessModelEntity> {
    const model = await this.getModel(organizationId, modelId);
    model.status = ProcessModelStatus.DEPRECATED;
    model.updatedBy = userId;
    return this.modelRepo.save(model);
  }

  async listModels(organizationId: string, filters: { type?: ProcessModelType; status?: ProcessModelStatus } = {}): Promise<ProcessModelEntity[]> {
    const qb = this.modelRepo.createQueryBuilder('m').where('m.organization_id = :orgId', { orgId: organizationId });
    if (filters.type) qb.andWhere('m.type = :type', { type: filters.type });
    if (filters.status) qb.andWhere('m.status = :status', { status: filters.status });
    return qb.orderBy('m.created_at', 'DESC').getMany();
  }

  async getVariants(modelId: string): Promise<ProcessVariantEntity[]> {
    const variants = await this.variantRepo.find({ where: { processModelId: modelId } });
    return variants.sort((a, b) => b.metrics.frequency - a.metrics.frequency);
  }

  async getInstances(modelId: string, filters: { status?: ProcessInstanceStatus; limit?: number } = {}): Promise<ProcessInstanceEntity[]> {
    const qb = this.instanceRepo.createQueryBuilder('i').where('i.processModelId = :modelId', { modelId });
    if (filters.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters.limit) qb.take(filters.limit);
    return qb.orderBy('i.startTime', 'DESC').getMany();
  }

  async reDiscover(organizationId: string, modelId: string): Promise<ProcessModelEntity> {
    const model = await this.getModel(organizationId, modelId);

    model.status = ProcessModelStatus.DISCOVERING;
    await this.modelRepo.save(model);

    void this.runDiscoveryAsync(modelId).catch((error) => {
      this.logger.error(`Discovery worker failed for model ${modelId}:`, error);
    });
    return model;
  }
}
