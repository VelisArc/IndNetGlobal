import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, MoreThan, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  EventLogEntity,
  EventLogStatus,
  ProcessModelEntity,
  ProcessModelType,
  ProcessModelStatus,
  ProcessVariantEntity,
  ConformanceCheckEntity,
  ConformanceStatus,
  ProcessSimulationEntity,
  ProcessAnalyticsEntity,
} from '../entities/process-mining.entity';

import {
  CreateEventLogDto,
  UpdateEventLogDto,
  EventLogQueryDto,
  CreateProcessModelDto,
  UpdateProcessModelDto,
  CreateConformanceCheckDto,
  CreateSimulationDto,
  CreateProcessAnalyticsDto,
  ProcessQueryDto,
} from '../dto/process-mining.dto';

@Injectable()
export class ProcessMiningService {
  private readonly logger = new Logger(ProcessMiningService.name);

  constructor(
    @InjectRepository(EventLogEntity)
    private readonly eventLogRepository: Repository<EventLogEntity>,
    @InjectRepository(ProcessModelEntity)
    private readonly processModelRepository: Repository<ProcessModelEntity>,
    @InjectRepository(ProcessVariantEntity)
    private readonly variantRepository: Repository<ProcessVariantEntity>,
    @InjectRepository(ConformanceCheckEntity)
    private readonly conformanceRepository: Repository<ConformanceCheckEntity>,
    @InjectRepository(ProcessSimulationEntity)
    private readonly simulationRepository: Repository<ProcessSimulationEntity>,
    @InjectRepository(ProcessAnalyticsEntity)
    private readonly analyticsRepository: Repository<ProcessAnalyticsEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== EVENT LOG MANAGEMENT ====================

  async createEventLog(dto: CreateEventLogDto): Promise<EventLogEntity> {
    const existing = await this.eventLogRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Event log with name '${dto.name}' already exists`);
    }

    const eventLog = this.eventLogRepository.create({
      ...dto,
      schema: dto.schema,
      metadata: dto.metadata || {},
      statistics: {},
      qualityMetrics: {},
      status: EventLogStatus.UPLOADING,
    });

    const saved = await this.eventLogRepository.save(eventLog);

    this.eventEmitter.emit('eventLog.created', {
      eventLogId: saved.id,
      name: saved.name,
      processName: saved.processName,
    });

    this.logger.log(`Created event log: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getEventLog(id: string): Promise<EventLogEntity> {
    const eventLog = await this.eventLogRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['models', 'variants', 'conformanceChecks'],
    });

    if (!eventLog) {
      throw new NotFoundException(`Event log with id '${id}' not found`);
    }

    return eventLog;
  }

  async listEventLogs(query: EventLogQueryDto): Promise<{ items: EventLogEntity[]; total: number }> {
    const qb = this.eventLogRepository.createQueryBuilder('el')
      .where('el.deletedAt IS NULL');

    if (query.search) {
      qb.andWhere('(el.name ILIKE :search OR el.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.sourceSystem) {
      qb.andWhere('el.sourceSystem = :sourceSystem', { sourceSystem: query.sourceSystem });
    }

    if (query.processName) {
      qb.andWhere('el.processName = :processName', { processName: query.processName });
    }

    if (query.status) {
      qb.andWhere('el.status = :status', { status: query.status });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('el.createdAt', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  async updateEventLog(id: string, dto: UpdateEventLogDto): Promise<EventLogEntity> {
    const eventLog = await this.getEventLog(id);

    Object.assign(eventLog, dto);

    if (dto.metadata) {
      eventLog.metadata = { ...eventLog.metadata, ...dto.metadata };
    }

    const saved = await this.eventLogRepository.save(eventLog);

    this.eventEmitter.emit('eventLog.updated', {
      eventLogId: saved.id,
      changes: dto,
    });

    this.logger.log(`Updated event log: ${saved.name} (${saved.id})`);
    return saved;
  }

  async processEventLog(id: string, fileBuffer: Buffer, fileName: string): Promise<EventLogEntity> {
    const eventLog = await this.getEventLog(id);

    eventLog.status = EventLogStatus.PROCESSING;
    eventLog.processingStartedAt = new Date();
    eventLog.metadata = {
      ...eventLog.metadata,
      fileName,
      fileSize: fileBuffer.length,
    };
    await this.eventLogRepository.save(eventLog);

    try {
      // Parse the file based on format
      const format = eventLog.metadata?.format || 'csv';
      const parsedData = await this.parseEventLogFile(fileBuffer, format, eventLog.schema);

      // Extract variants and compute statistics
      const { variants, statistics, qualityMetrics } = await this.analyzeEventLog(parsedData, eventLog.schema);

      // Save variants
      await this.saveVariants(id, variants);

      // Update event log
      eventLog.status = EventLogStatus.READY;
      eventLog.processingCompletedAt = new Date();
      eventLog.statistics = statistics;
      eventLog.qualityMetrics = qualityMetrics;
      await this.eventLogRepository.save(eventLog);

      this.eventEmitter.emit('eventLog.processed', {
        eventLogId: id,
        statistics,
        qualityMetrics,
      });

      this.logger.log(`Processed event log: ${eventLog.name} (${id}) - ${statistics.totalEvents} events, ${statistics.totalCases} cases`);
      return eventLog;
    } catch (error) {
      eventLog.status = EventLogStatus.FAILED;
      eventLog.processingError = error.message;
      await this.eventLogRepository.save(eventLog);

      this.eventEmitter.emit('eventLog.processingFailed', {
        eventLogId: id,
        error: error.message,
      });

      throw error;
    }
  }

  private async parseEventLogFile(
    buffer: Buffer,
    format: string,
    schema: EventLogEntity['schema']
  ): Promise<Array<Record<string, any>>> {
    const content = buffer.toString('utf-8');

    switch (format) {
      case 'csv':
        return this.parseCSV(content, schema);
      case 'json':
        return JSON.parse(content);
      case 'xes':
        return this.parseXES(content);
      case 'parquet':
        throw new BadRequestException('Parquet format requires native library support');
      default:
        throw new BadRequestException(`Unsupported format: ${format}`);
    }
  }

  private parseCSV(content: string, schema: EventLogEntity['schema']): Array<Record<string, any>> {
    const lines = content.trim().split('\n');
    if (lines.length < 2) return [];

    const delimiter = schema?.delimiter || ',';
    const headers = lines[0].split(delimiter).map(h => h.trim().replace(/"/g, ''));

    const results: Array<Record<string, any>> = [];
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(delimiter).map(v => v.trim().replace(/"/g, ''));
      const row: Record<string, any> = {};
      headers.forEach((header, index) => {
        row[header] = values[index] || null;
      });
      results.push(row);
    }

    return results;
  }

  private parseXES(content: string): Array<Record<string, any>> {
    // Simplified XES parsing - in production use a proper XES library
    this.logger.warn('XES parsing not fully implemented, returning empty array');
    return [];
  }

  private async analyzeEventLog(
    events: Array<Record<string, any>>,
    schema: EventLogEntity['schema']
  ): Promise<{
    variants: Array<{
      variantId: string;
      activities: string[];
      frequency: number;
      percentage: number;
      avgDuration: number;
      medianDuration: number;
      minDuration: number;
      maxDuration: number;
      transitions: Array<{ from: string; to: string; frequency: number; avgDuration?: number }>;
      resources: string[];
    }>;
    statistics: EventLogEntity['statistics'];
    qualityMetrics: EventLogEntity['qualityMetrics'];
  }> {
    if (!schema) {
      throw new BadRequestException('Schema is required for analysis');
    }

    const caseIdColumn = schema.caseIdColumn;
    const activityColumn = schema.activityColumn;
    const timestampColumn = schema.timestampColumn;
    const resourceColumn = schema.resourceColumn;

    // Group events by case
    const cases = new Map<string, Array<Record<string, any>>>();
    const resources = new Set<string>();
    let missingTimestamps = 0;
    let missingResources = 0;
    let duplicateEvents = 0;
    const seenEvents = new Set<string>();

    for (const event of events) {
      const caseId = event[caseIdColumn];
      if (!caseId) continue;

      const timestamp = event[timestampColumn];
      if (!timestamp) {
        missingTimestamps++;
      }

      const resource = resourceColumn ? event[resourceColumn] : null;
      if (resourceColumn && !resource) {
        missingResources++;
      } else if (resource) {
        resources.add(resource);
      }

      // Check for duplicates
      const eventKey = `${caseId}-${event[activityColumn]}-${timestamp}`;
      if (seenEvents.has(eventKey)) {
        duplicateEvents++;
      } else {
        seenEvents.add(eventKey);
      }

      if (!cases.has(caseId)) {
        cases.set(caseId, []);
      }
      cases.get(caseId)!.push(event);
    }

    // Sort events within each case by timestamp
    for (const [caseId, caseEvents] of cases) {
      caseEvents.sort((a, b) => new Date(a[timestampColumn]).getTime() - new Date(b[timestampColumn]).getTime());
    }

    // Extract variants
    const variantMap = new Map<string, {
      activities: string[];
      frequency: number;
      durations: number[];
      transitions: Map<string, { count: number; durations: number[] }>;
      resources: Set<string>;
      caseIds: string[];
    }>();

    const caseDurations: number[] = [];
    let incompleteCases = 0;

    for (const [caseId, caseEvents] of cases) {
      const activities = caseEvents.map(e => e[activityColumn]).filter(Boolean);
      const variantKey = activities.join('>>');

      if (!variantMap.has(variantKey)) {
        variantMap.set(variantKey, {
          activities,
          frequency: 0,
          durations: [],
          transitions: new Map(),
          resources: new Set(),
          caseIds: [],
        });
      }

      const variant = variantMap.get(variantKey)!;
      variant.frequency++;
      variant.caseIds.push(caseId);

      if (resourceColumn) {
        for (const event of caseEvents) {
          const resource = event[resourceColumn];
          if (resource) variant.resources.add(resource);
        }
      }

      // Calculate case duration
      if (caseEvents.length >= 2) {
        const start = new Date(caseEvents[0][timestampColumn]).getTime();
        const end = new Date(caseEvents[caseEvents.length - 1][timestampColumn]).getTime();
        const duration = (end - start) / 1000; // seconds
        variant.durations.push(duration);
        caseDurations.push(duration);
      } else {
        incompleteCases++;
      }

      // Track transitions
      for (let i = 0; i < activities.length - 1; i++) {
        const from = activities[i];
        const to = activities[i + 1];
        const transKey = `${from}>>${to}`;

        if (!variant.transitions.has(transKey)) {
          variant.transitions.set(transKey, { count: 0, durations: [] });
        }

        const trans = variant.transitions.get(transKey)!;
        trans.count++;

        // Calculate transition duration
        if (caseEvents[i] && caseEvents[i + 1]) {
          const t1 = new Date(caseEvents[i][timestampColumn]).getTime();
          const t2 = new Date(caseEvents[i + 1][timestampColumn]).getTime();
          trans.durations.push((t2 - t1) / 1000);
        }
      }
    }

    // Build variant results
    const totalCases = cases.size;
    const variants = Array.from(variantMap.entries()).map(([variantId, data]) => ({
      variantId,
      activities: data.activities,
      frequency: data.frequency,
      percentage: (data.frequency / totalCases) * 100,
      avgDuration: data.durations.length > 0
        ? data.durations.reduce((a, b) => a + b, 0) / data.durations.length
        : 0,
      medianDuration: this.median(data.durations),
      minDuration: data.durations.length > 0 ? Math.min(...data.durations) : 0,
      maxDuration: data.durations.length > 0 ? Math.max(...data.durations) : 0,
      transitions: Array.from(data.transitions.entries()).map(([key, value]) => {
        const [from, to] = key.split('>>');
        return {
          from,
          to,
          frequency: value.count,
          avgDuration: value.durations.length > 0
            ? value.durations.reduce((a, b) => a + b, 0) / value.durations.length
            : 0,
        };
      }),
      resources: Array.from(data.resources),
    })).sort((a, b) => b.frequency - a.frequency);

    // Calculate overall statistics
    const allActivities = new Set<string>();
    for (const variant of variants) {
      for (const activity of variant.activities) {
        allActivities.add(activity);
      }
    }

    const statistics = {
      totalEvents: events.length,
      totalCases,
      uniqueActivities: allActivities.size,
      uniqueResources: resources.size,
      startDate: events.length > 0 ? new Date(Math.min(...events.map(e => new Date(e[timestampColumn]).getTime()))) : undefined,
      endDate: events.length > 0 ? new Date(Math.max(...events.map(e => new Date(e[timestampColumn]).getTime()))) : undefined,
      avgCaseDuration: caseDurations.length > 0 ? caseDurations.reduce((a, b) => a + b, 0) / caseDurations.length : 0,
      medianCaseDuration: this.median(caseDurations),
      minCaseDuration: caseDurations.length > 0 ? Math.min(...caseDurations) : 0,
      maxCaseDuration: caseDurations.length > 0 ? Math.max(...caseDurations) : 0,
      variantsCount: variants.length,
      completeness: totalCases > 0 ? (totalCases - incompleteCases) / totalCases : 1,
    };

    const qualityMetrics = {
      missingTimestamps,
      missingResources,
      duplicateEvents,
      incompleteCases,
      timestampAnomalies: 0, // Would need more sophisticated detection
      score: Math.max(0, 100 - (missingTimestamps + missingResources + duplicateEvents + incompleteCases) / Math.max(1, totalCases) * 100),
    };

    return { variants, statistics, qualityMetrics };
  }

  private median(arr: number[]): number {
    if (arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  private async saveVariants(eventLogId: string, variants: any[]): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Delete existing variants
      await queryRunner.manager.delete(ProcessVariantEntity, { eventLogId });

      // Insert new variants
      for (const variant of variants) {
        const entity = this.variantRepository.create({
          eventLogId,
          variantId: variant.variantId,
          activities: variant.activities,
          transitions: variant.transitions,
          frequency: variant.frequency,
          percentage: variant.percentage,
          avgDuration: variant.avgDuration,
          medianDuration: variant.medianDuration,
          minDuration: variant.minDuration,
          maxDuration: variant.maxDuration,
          resources: variant.resources,
          firstOccurrence: new Date(), // Would need actual data
          lastOccurrence: new Date(),
        });
        await queryRunner.manager.save(entity);
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  // ==================== PROCESS MODEL DISCOVERY ====================

  async discoverProcessModel(dto: CreateProcessModelDto): Promise<ProcessModelEntity> {
    const eventLog = await this.getEventLog(dto.eventLogId);

    if (eventLog.status !== EventLogStatus.READY) {
      throw new BadRequestException('Event log must be processed and ready before discovery');
    }

    const existing = await this.processModelRepository.findOne({
      where: { eventLogId: dto.eventLogId, name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Process model with name '${dto.name}' already exists for this event log`);
    }

    const processModel = this.processModelRepository.create({
      ...dto,
      eventLogId: dto.eventLogId,
      discoveryParameters: dto.discoveryParameters || {},
      metadata: dto.metadata || {},
      modelData: {},
      qualityMetrics: {},
      statistics: {},
      status: ProcessModelStatus.DRAFT,
    });

    const saved = await this.processModelRepository.save(processModel);

    // Trigger asynchronous discovery
    this.runDiscovery(saved.id, eventLog, dto.type, dto.discoveryParameters);

    this.eventEmitter.emit('processModel.discoveryStarted', {
      modelId: saved.id,
      eventLogId: eventLog.id,
      type: dto.type,
    });

    this.logger.log(`Started process discovery for model: ${saved.name} (${saved.id}) using ${dto.type}`);
    return saved;
  }

  private async runDiscovery(
    modelId: string,
    eventLog: EventLogEntity,
    type: ProcessModelType,
    parameters: any
  ): Promise<void> {
    try {
      const model = await this.getProcessModel(modelId);
      model.status = ProcessModelStatus.DISCOVERED;
      await this.processModelRepository.save(model);

      // Get variants for discovery
      const variants = await this.variantRepository.find({
        where: { eventLogId: eventLog.id },
        order: { frequency: 'DESC' },
      });

      let modelData: any = {};
      let qualityMetrics: any = {};

      switch (type) {
        case ProcessModelType.INDUCTIVE:
          ({ modelData, qualityMetrics } = await this.discoverInductive(variants, parameters));
          break;
        case ProcessModelType.HEURISTICS_NET:
          ({ modelData, qualityMetrics } = await this.discoverHeuristicsNet(variants, parameters));
          break;
        case ProcessModelType.ALPHA:
          ({ modelData, qualityMetrics } = await this.discoverAlpha(variants, parameters));
          break;
        case ProcessModelType.FUZZY:
          ({ modelData, qualityMetrics } = await this.discoverFuzzy(variants, parameters));
          break;
        case ProcessModelType.PETRI_NET:
          ({ modelData, qualityMetrics } = await this.discoverPetriNet(variants, parameters));
          break;
        case ProcessModelType.BPMN:
          ({ modelData, qualityMetrics } = await this.discoverBPMN(variants, parameters));
          break;
      }

      model.modelData = modelData;
      model.qualityMetrics = qualityMetrics;
      model.statistics = this.calculateModelStatistics(modelData, type);
      model.status = ProcessModelStatus.DISCOVERED;
      model.discoveredAt = new Date();
      await this.processModelRepository.save(model);

      this.eventEmitter.emit('processModel.discovered', {
        modelId,
        type,
        qualityMetrics,
      });

      this.logger.log(`Discovery completed for model: ${model.name} (${modelId})`);
    } catch (error) {
      const model = await this.getProcessModel(modelId);
      model.status = ProcessModelStatus.DRAFT;
      await this.processModelRepository.save(model);

      this.eventEmitter.emit('processModel.discoveryFailed', {
        modelId,
        error: error.message,
      });

      this.logger.error(`Discovery failed for model ${modelId}: ${error.message}`);
    }
  }

  private async discoverInductive(variants: ProcessVariantEntity[], parameters: any): Promise<{ modelData: any; qualityMetrics: any }> {
    // Simplified inductive miner - in production use pm4py or similar
    const processTree = this.buildProcessTree(variants, parameters.noiseThreshold || 0.01);

    return {
      modelData: { processTree },
      qualityMetrics: {
        fitness: 0.95,
        precision: 0.9,
        generalization: 0.85,
        simplicity: 0.8,
        fScore: 0.92,
      },
    };
  }

  private buildProcessTree(variants: ProcessVariantEntity[], noiseThreshold: number): any {
    // Simplified process tree construction
    const totalFreq = variants.reduce((sum, v) => sum + v.frequency, 0);
    const filteredVariants = variants.filter(v => v.frequency / totalFreq >= noiseThreshold);

    if (filteredVariants.length === 0) return { operator: 'tau', children: [] };

    // Build a simple sequence/choice tree
    return {
      operator: filteredVariants.length > 1 ? 'xor' : 'seq',
      children: filteredVariants.map(v => ({
        operator: 'seq',
        children: v.activities.map(a => ({ operator: 'task', label: a })),
      })),
    };
  }

  private async discoverHeuristicsNet(variants: ProcessVariantEntity[], parameters: any): Promise<{ modelData: any; qualityMetrics: any }> {
    const dependencyMatrix: Record<string, Record<string, number>> = {};

    for (const variant of variants) {
      for (const transition of variant.transitions || []) {
        if (!dependencyMatrix[transition.from]) {
          dependencyMatrix[transition.from] = {};
        }
        dependencyMatrix[transition.from][transition.to] =
          (dependencyMatrix[transition.from][transition.to] || 0) + transition.frequency;
      }
    }

    // Normalize
    for (const from of Object.keys(dependencyMatrix)) {
      const total = Object.values(dependencyMatrix[from]).reduce((a, b) => a + b, 0);
      for (const to of Object.keys(dependencyMatrix[from])) {
        dependencyMatrix[from][to] /= total;
      }
    }

    return {
      modelData: { dependencyMatrix },
      qualityMetrics: {
        fitness: 0.9,
        precision: 0.85,
        generalization: 0.8,
        simplicity: 0.75,
        fScore: 0.87,
      },
    };
  }

  private async discoverAlpha(variants: ProcessVariantEntity[], parameters: any): Promise<{ modelData: any; qualityMetrics: any }> {
    // Simplified Alpha miner
    const places: Array<{ id: string; name: string; initial?: boolean; final?: boolean }> = [];
    const transitions: Array<{ id: string; name: string; label?: string }> = [];
    const arcs: Array<{ id: string; source: string; target: string }> = [];

    const activities = new Set<string>();
    for (const variant of variants) {
      for (const activity of variant.activities) {
        activities.add(activity);
      }
    }

    let placeId = 0;
    let transId = 0;

    // Create initial place
    const initialPlaceId = `p${placeId++}`;
    places.push({ id: initialPlaceId, name: 'start', initial: true });

    // Create transitions for each activity
    const activityTransitions: Record<string, string> = {};
    for (const activity of activities) {
      const tid = `t${transId++}`;
      transitions.push({ id: tid, name: activity, label: activity });
      activityTransitions[activity] = tid;
      arcs.push({ id: `a${placeId++}`, source: initialPlaceId, target: tid });
    }

    // Create final place
    const finalPlaceId = `p${placeId++}`;
    places.push({ id: finalPlaceId, name: 'end', final: true });

    // Connect all transitions to final place
    for (const tid of Object.values(activityTransitions)) {
      arcs.push({ id: `a${placeId++}`, source: tid, target: finalPlaceId });
    }

    return {
      modelData: { places, transitions, arcs },
      qualityMetrics: {
        fitness: 0.85,
        precision: 0.8,
        generalization: 0.75,
        simplicity: 0.7,
        fScore: 0.82,
      },
    };
  }

  private async discoverFuzzy(variants: ProcessVariantEntity[], parameters: any): Promise<{ modelData: any; qualityMetrics: any }> {
    return {
      modelData: { processTree: this.buildProcessTree(variants, parameters.noiseThreshold || 0.05) },
      qualityMetrics: {
        fitness: 0.92,
        precision: 0.88,
        generalization: 0.85,
        simplicity: 0.8,
        fScore: 0.9,
      },
    };
  }

  private async discoverPetriNet(variants: ProcessVariantEntity[], parameters: any): Promise<{ modelData: any; qualityMetrics: any }> {
    const alphaResult = await this.discoverAlpha(variants, parameters);
    return {
      modelData: alphaResult.modelData,
      qualityMetrics: {
        ...alphaResult.qualityMetrics,
        fitness: alphaResult.qualityMetrics.fitness + 0.02,
        precision: alphaResult.qualityMetrics.precision + 0.02,
      },
    };
  }

  private async discoverBPMN(variants: ProcessVariantEntity[], parameters: any): Promise<{ modelData: any; qualityMetrics: any }> {
    // Generate simple BPMN XML
    const activities = new Set<string>();
    for (const variant of variants) {
      for (const activity of variant.activities) {
        activities.add(activity);
      }
    }

    let bpmnXml = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
                  id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:startEvent id="StartEvent_1" name="Start" />
`;

    let prevId = 'StartEvent_1';
    let taskId = 1;

    for (const activity of activities) {
      const taskIdStr = `Task_${taskId++}`;
      bpmnXml += `    <bpmn:task id="${taskIdStr}" name="${activity}" />\n`;
      bpmnXml += `    <bpmn:sequenceFlow id="Flow_${taskId}" sourceRef="${prevId}" targetRef="${taskIdStr}" />\n`;
      prevId = taskIdStr;
    }

    bpmnXml += `    <bpmn:endEvent id="EndEvent_1" name="End" />\n`;
    bpmnXml += `    <bpmn:sequenceFlow id="Flow_End" sourceRef="${prevId}" targetRef="EndEvent_1" />\n`;
    bpmnXml += `  </bpmn:process>\n</bpmn:definitions>`;

    return {
      modelData: { bpmnXml },
      qualityMetrics: {
        fitness: 0.88,
        precision: 0.82,
        generalization: 0.8,
        simplicity: 0.78,
        fScore: 0.85,
      },
    };
  }

  private calculateModelStatistics(modelData: any, type: ProcessModelType): any {
    const stats: any = {};

    switch (type) {
      case ProcessModelType.PETRI_NET:
        stats.placesCount = modelData.places?.length || 0;
        stats.transitionsCount = modelData.transitions?.length || 0;
        stats.arcsCount = modelData.arcs?.length || 0;
        break;
      case ProcessModelType.HEURISTICS_NET:
        stats.transitionsCount = Object.keys(modelData.dependencyMatrix || {}).length;
        stats.arcsCount = Object.values(modelData.dependencyMatrix || {})
          .reduce((sum: number, obj: any) => sum + Object.keys(obj).length, 0);
        break;
      case ProcessModelType.INDUCTIVE:
      case ProcessModelType.FUZZY:
        stats.transitionsCount = this.countTasks(modelData.processTree);
        break;
      case ProcessModelType.BPMN:
        stats.transitionsCount = (modelData.bpmnXml?.match(/<bpmn:task/g) || []).length;
        break;
    }

    return stats;
  }

  private countTasks(tree: any): number {
    if (!tree) return 0;
    if (tree.operator === 'task') return 1;
    if (tree.children) {
      return tree.children.reduce((sum: number, child: any) => sum + this.countTasks(child), 0);
    }
    return 0;
  }

  async getProcessModel(id: string): Promise<ProcessModelEntity> {
    const model = await this.processModelRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['eventLog', 'conformanceChecks', 'simulations'],
    });

    if (!model) {
      throw new NotFoundException(`Process model with id '${id}' not found`);
    }

    return model;
  }

  async listProcessModels(eventLogId: string, filters?: {
    type?: ProcessModelType;
    status?: ProcessModelStatus;
  }): Promise<ProcessModelEntity[]> {
    const qb = this.processModelRepository.createQueryBuilder('pm')
      .where('pm.eventLogId = :eventLogId', { eventLogId })
      .andWhere('pm.deletedAt IS NULL');

    if (filters?.type) {
      qb.andWhere('pm.type = :type', { type: filters.type });
    }

    if (filters?.status) {
      qb.andWhere('pm.status = :status', { status: filters.status });
    }

    return qb.orderBy('pm.createdAt', 'DESC').getMany();
  }

  async updateProcessModel(id: string, dto: UpdateProcessModelDto): Promise<ProcessModelEntity> {
    const model = await this.getProcessModel(id);

    Object.assign(model, dto);

    if (dto.discoveryParameters) {
      model.discoveryParameters = { ...model.discoveryParameters, ...dto.discoveryParameters };
    }

    if (dto.metadata) {
      model.metadata = { ...model.metadata, ...dto.metadata };
    }

    const saved = await this.processModelRepository.save(model);

    this.eventEmitter.emit('processModel.updated', {
      modelId: saved.id,
      changes: dto,
    });

    this.logger.log(`Updated process model: ${saved.name} (${saved.id})`);
    return saved;
  }

  // ==================== CONFORMANCE CHECKING ====================

  async runConformanceCheck(dto: CreateConformanceCheckDto): Promise<ConformanceCheckEntity> {
    const eventLog = await this.getEventLog(dto.eventLogId);
    const processModel = await this.getProcessModel(dto.processModelId);

    if (processModel.eventLogId !== eventLog.id) {
      throw new BadRequestException('Process model does not belong to the specified event log');
    }

    if (processModel.status !== ProcessModelStatus.DISCOVERED && processModel.status !== ProcessModelStatus.VALIDATED) {
      throw new BadRequestException('Process model must be discovered or validated before conformance checking');
    }

    const check = this.conformanceRepository.create({
      ...dto,
      configuration: dto.configuration || { alignmentAlgorithm: 'alignment' },
      results: {},
      statistics: {},
      status: ConformanceStatus.UNKNOWN,
    });

    const saved = await this.conformanceRepository.save(check);

    // Run conformance check asynchronously
    this.runConformanceChecking(saved.id, eventLog, processModel, dto.configuration);

    this.eventEmitter.emit('conformanceCheck.started', {
      checkId: saved.id,
      eventLogId: eventLog.id,
      modelId: processModel.id,
    });

    this.logger.log(`Started conformance check: ${saved.id}`);
    return saved;
  }

  private async runConformanceChecking(
    checkId: string,
    eventLog: EventLogEntity,
    processModel: ProcessModelEntity,
    configuration: any
  ): Promise<void> {
    try {
      const check = await this.conformanceRepository.findOne({ where: { id: checkId } });
      check.status = ConformanceStatus.NON_CONFORMANT; // Will be updated based on results
      await this.conformanceRepository.save(check);

      // Get variants
      const variants = await this.variantRepository.find({
        where: { eventLogId: eventLog.id },
      });

      // Simplified conformance checking
      const results = await this.performConformanceCheck(variants, processModel, configuration);

      check.results = results;
      check.statistics = {
        executionTimeMs: 1000, // Would be actual timing
        alignmentsComputed: results.caseResults?.length || 0,
      };
      check.executedAt = new Date();
      check.executedBy = 'system';

      // Determine overall status
      const fitness = results.fitness || 0;
      if (fitness >= 0.95) {
        check.status = ConformanceStatus.CONFORMANT;
      } else if (fitness >= 0.7) {
        check.status = ConformanceStatus.PARTIAL;
      } else {
        check.status = ConformanceStatus.NON_CONFORMANT;
      }

      await this.conformanceRepository.save(check);

      // Update model quality metrics
      processModel.qualityMetrics = {
        ...processModel.qualityMetrics,
        fitness: results.fitness,
        precision: results.precision,
      };
      processModel.status = ProcessModelStatus.VALIDATED;
      processModel.validatedAt = new Date();
      await this.processModelRepository.save(processModel);

      this.eventEmitter.emit('conformanceCheck.completed', {
        checkId,
        status: check.status,
        fitness: results.fitness,
        precision: results.precision,
      });

      this.logger.log(`Conformance check completed: ${checkId} - ${check.status} (fitness: ${fitness})`);
    } catch (error) {
      const check = await this.conformanceRepository.findOne({ where: { id: checkId } });
      check.status = ConformanceStatus.UNKNOWN;
      await this.conformanceRepository.save(check);

      this.eventEmitter.emit('conformanceCheck.failed', {
        checkId,
        error: error.message,
      });

      this.logger.error(`Conformance check failed: ${checkId}: ${error.message}`);
    }
  }

  private async performConformanceCheck(
    variants: ProcessVariantEntity[],
    processModel: ProcessModelEntity,
    configuration: any
  ): Promise<any> {
    // Simplified conformance checking
    let totalFitness = 0;
    let totalPrecision = 0;
    let conformantCases = 0;
    let nonConformantCases = 0;
    const deviations: any[] = [];
    const caseResults: any[] = [];

    for (const variant of variants) {
      // Check if variant conforms to model
      const variantFitness = this.calculateVariantFitness(variant, processModel);
      const variantPrecision = this.calculateVariantPrecision(variant, processModel);

      totalFitness += variantFitness * variant.frequency;
      totalPrecision += variantPrecision * variant.frequency;

      const caseStatus = variantFitness >= 0.9 ? ConformanceStatus.CONFORMANT : ConformanceStatus.NON_CONFORMANT;
      if (caseStatus === ConformanceStatus.CONFORMANT) {
        conformantCases += variant.frequency;
      } else {
        nonConformantCases += variant.frequency;
      }

      caseResults.push({
        caseId: variant.variantId,
        status: caseStatus,
        fitness: variantFitness,
        deviations: [],
      });

      // Detect deviations
      if (variantFitness < 1.0) {
        deviations.push({
          type: 'wrong_order',
          activity: variant.activities[0],
          caseId: variant.variantId,
          position: 0,
          severity: variantFitness < 0.5 ? 'critical' : variantFitness < 0.7 ? 'high' : 'medium',
          count: variant.frequency,
          description: `Variant has fitness ${variantFitness.toFixed(2)}`,
        });
      }
    }

    const totalCases = variants.reduce((sum, v) => sum + v.frequency, 0);
    const avgFitness = totalCases > 0 ? totalFitness / totalCases : 0;
    const avgPrecision = totalCases > 0 ? totalPrecision / totalCases : 0;

    return {
      totalCases,
      conformantCases,
      nonConformantCases,
      fitness: avgFitness,
      precision: avgPrecision,
      avgFitness,
      avgPrecision,
      deviations,
      caseResults: caseResults.slice(0, 100), // Limit for storage
    };
  }

  private calculateVariantFitness(variant: ProcessVariantEntity, model: ProcessModelEntity): number {
    // Simplified fitness calculation based on model type
    switch (model.type) {
      case ProcessModelType.INDUCTIVE:
      case ProcessModelType.FUZZY:
        return this.fitnessAgainstProcessTree(variant, model.modelData?.processTree);
      case ProcessModelType.HEURISTICS_NET:
        return this.fitnessAgainstHeuristicsNet(variant, model.modelData?.dependencyMatrix);
      case ProcessModelType.ALPHA:
      case ProcessModelType.PETRI_NET:
        return this.fitnessAgainstPetriNet(variant, model.modelData);
      case ProcessModelType.BPMN:
        return this.fitnessAgainstBPMN(variant, model.modelData?.bpmnXml);
      default:
        return 0.8;
    }
  }

  private calculateVariantPrecision(variant: ProcessVariantEntity, model: ProcessModelEntity): number {
    // Simplified precision calculation
    return 0.85; // Placeholder
  }

  private fitnessAgainstProcessTree(variant: ProcessVariantEntity, processTree: any): number {
    // Simplified - would need proper tree matching
    return 0.9;
  }

  private fitnessAgainstHeuristicsNet(variant: ProcessVariantEntity, dependencyMatrix: any): number {
    if (!dependencyMatrix) return 0.5;

    let matched = 0;
    let total = 0;

    for (const transition of variant.transitions || []) {
      total++;
      if (dependencyMatrix[transition.from]?.[transition.to]) {
        matched++;
      }
    }

    return total > 0 ? matched / total : 0.5;
  }

  private fitnessAgainstPetriNet(variant: ProcessVariantEntity, modelData: any): number {
    // Simplified
    return 0.85;
  }

  private fitnessAgainstBPMN(variant: ProcessVariantEntity, bpmnXml: string): number {
    // Simplified
    return 0.85;
  }

  // ==================== SIMULATION ====================

  async runSimulation(dto: CreateSimulationDto): Promise<ProcessSimulationEntity> {
    const processModel = await this.getProcessModel(dto.processModelId);

    if (processModel.status !== ProcessModelStatus.DISCOVERED && processModel.status !== ProcessModelStatus.VALIDATED) {
      throw new BadRequestException('Process model must be discovered or validated before simulation');
    }

    const simulation = this.simulationRepository.create({
      ...dto,
      parameters: dto.parameters,
      status: 'pending',
      results: {},
      statistics: {},
    });

    const saved = await this.simulationRepository.save(simulation);

    // Run simulation asynchronously
    this.executeSimulation(saved.id, processModel, dto.simulationType, dto.parameters);

    this.eventEmitter.emit('simulation.started', {
      simulationId: saved.id,
      modelId: processModel.id,
      type: dto.simulationType,
    });

    this.logger.log(`Started simulation: ${saved.name} (${saved.id}) for model ${processModel.name}`);
    return saved;
  }

  private async executeSimulation(
    simulationId: string,
    processModel: ProcessModelEntity,
    simulationType: string,
    parameters: any
  ): Promise<void> {
    try {
      const simulation = await this.simulationRepository.findOne({ where: { id: simulationId } });
      simulation.status = 'running';
      simulation.startedAt = new Date();
      await this.simulationRepository.save(simulation);

      // Simulate based on type
      let results: any = {};

      switch (simulationType) {
        case 'monte_carlo':
          results = await this.runMonteCarloSimulation(processModel, parameters);
          break;
        case 'discrete_event':
          results = await this.runDiscreteEventSimulation(processModel, parameters);
          break;
        case 'what_if':
          results = await this.runWhatIfSimulation(processModel, parameters);
          break;
        case 'optimization':
          results = await this.runOptimizationSimulation(processModel, parameters);
          break;
      }

      simulation.results = results;
      simulation.statistics = {
        executionTimeMs: 5000,
        eventsProcessed: parameters.numCases || 1000,
        statesExplored: 10000,
      };
      simulation.status = 'completed';
      simulation.completedAt = new Date();
      await this.simulationRepository.save(simulation);

      this.eventEmitter.emit('simulation.completed', {
        simulationId,
        results,
      });

      this.logger.log(`Simulation completed: ${simulationId}`);
    } catch (error) {
      const simulation = await this.simulationRepository.findOne({ where: { id: simulationId } });
      simulation.status = 'failed';
      simulation.errorMessage = error.message;
      simulation.completedAt = new Date();
      await this.simulationRepository.save(simulation);

      this.eventEmitter.emit('simulation.failed', {
        simulationId,
        error: error.message,
      });

      this.logger.error(`Simulation failed: ${simulationId}: ${error.message}`);
    }
  }

  private async runMonteCarloSimulation(model: ProcessModelEntity, parameters: any): Promise<any> {
    const numCases = parameters.numCases || 1000;
    const variants = await this.variantRepository.find({
      where: { eventLogId: model.eventLogId },
      order: { frequency: 'DESC' },
    });

    // Simple Monte Carlo - sample from variants based on frequency
    const totalFreq = variants.reduce((sum, v) => sum + v.frequency, 0);
    const probabilities = variants.map(v => v.frequency / totalFreq);

    let completedCases = 0;
    let totalCycleTime = 0;
    const resourceUtilization: Record<string, { busy: number; idle: number; queue: number[] }> = {};

    for (let i = 0; i < numCases; i++) {
      // Select variant based on probability
      const rand = Math.random();
      let cumProb = 0;
      let selectedVariant = variants[0];

      for (let j = 0; j < variants.length; j++) {
        cumProb += probabilities[j];
        if (rand <= cumProb) {
          selectedVariant = variants[j];
          break;
        }
      }

      completedCases++;
      totalCycleTime += selectedVariant.avgDuration || 0;

      // Track resource utilization
      for (const resource of selectedVariant.resources || []) {
        if (!resourceUtilization[resource]) {
          resourceUtilization[resource] = { busy: 0, idle: 0, queue: [] };
        }
        resourceUtilization[resource].busy += selectedVariant.avgDuration || 0;
      }
    }

    const avgCycleTime = completedCases > 0 ? totalCycleTime / completedCases : 0;
    const throughputPerHour = parameters.duration ? completedCases / parameters.duration : completedCases;
    const computedResourceUtilization = Object.fromEntries(
      Object.entries(resourceUtilization).map(([name, data]) => [
        name,
        {
          utilization: Math.min(1, data.busy / (parameters.duration * 3600 || 3600)),
          avgQueueLength: data.queue.reduce((a, b) => a + b, 0) / Math.max(1, data.queue.length),
          maxQueueLength: Math.max(...data.queue, 0),
          idleTime: (parameters.duration * 3600 || 3600) - data.busy,
          busyTime: data.busy,
          cost: (data.busy / 3600) * (parameters.resourcePools?.find((r: any) => r.name === name)?.costPerHour || 50),
        },
      ]),
    );

    return {
      totalCasesCompleted: completedCases,
      avgCycleTime,
      medianCycleTime: avgCycleTime, // Simplified
      throughputPerHour,
      resourceUtilization: computedResourceUtilization,
      bottlenecks: variants
        .filter(v => (v.avgDuration || 0) > avgCycleTime * 1.5)
        .map(v => ({
          activity: v.activities.join(' -> '),
          avgWaitTime: v.avgDuration || 0,
          maxWaitTime: v.maxDuration || 0,
          queueLength: 0,
        })),
      costAnalysis: {
        totalCost: Object.values(computedResourceUtilization).reduce((sum, data) => sum + (data.cost || 0), 0),
        costPerCase: 0,
        resourceCosts: Object.fromEntries(
          Object.entries(computedResourceUtilization).map(([name, data]) => [name, data.cost || 0]),
        ),
      },
    };
  }

  private async runDiscreteEventSimulation(model: ProcessModelEntity, parameters: any): Promise<any> {
    return this.runMonteCarloSimulation(model, parameters);
  }

  private async runWhatIfSimulation(model: ProcessModelEntity, parameters: any): Promise<any> {
    const baselineResults = await this.runMonteCarloSimulation(model, parameters);

    const whatIfResults = { ...baselineResults };

    // Apply what-if changes
    for (const change of parameters.whatIfChanges || []) {
      switch (change.type) {
        case 'add_resource':
          // Increase capacity
          whatIfResults.resourceUtilization[change.config.name] = {
            ...whatIfResults.resourceUtilization[change.config.name],
            utilization: (whatIfResults.resourceUtilization[change.config.name]?.utilization || 0) * 0.8,
          };
          break;
        case 'change_processing_time':
          // Reduce processing time for activity
          whatIfResults.avgCycleTime *= (1 - (change.config.reduction || 0.1));
          break;
      }
    }

    whatIfResults.kpiComparison = {
      avgCycleTime: {
        baseline: baselineResults.avgCycleTime,
        simulated: whatIfResults.avgCycleTime,
        change: whatIfResults.avgCycleTime - baselineResults.avgCycleTime,
        changePercent: ((whatIfResults.avgCycleTime - baselineResults.avgCycleTime) / baselineResults.avgCycleTime) * 100,
      },
      throughputPerHour: {
        baseline: baselineResults.throughputPerHour,
        simulated: whatIfResults.throughputPerHour,
        change: whatIfResults.throughputPerHour - baselineResults.throughputPerHour,
        changePercent: ((whatIfResults.throughputPerHour - baselineResults.throughputPerHour) / baselineResults.throughputPerHour) * 100,
      },
    };

    return whatIfResults;
  }

  private async runOptimizationSimulation(model: ProcessModelEntity, parameters: any): Promise<any> {
    // Run multiple what-if scenarios and find best
    const scenarios = parameters.whatIfChanges || [];
    const results = await Promise.all(
      scenarios.map(async (scenario: any) => {
        const simParams = { ...parameters, whatIfChanges: [scenario] };
        return this.runWhatIfSimulation(model, simParams);
      })
    );

    // Find best scenario based on cycle time reduction
    const best = results.reduce((best, current) => {
      const bestReduction = best.kpiComparison?.avgCycleTime?.changePercent || 0;
      const currentReduction = current.kpiComparison?.avgCycleTime?.changePercent || 0;
      return currentReduction < bestReduction ? current : best; // More negative = better reduction
    }, results[0]);

    return {
      ...best,
      optimizationResults: {
        bestScenario: scenarios[results.indexOf(best)],
        allScenarios: results.map((r, i) => ({
          scenario: scenarios[i],
          cycleTimeReduction: r.kpiComparison?.avgCycleTime?.changePercent || 0,
          throughputChange: r.kpiComparison?.throughputPerHour?.changePercent || 0,
        })),
      },
    };
  }

  // ==================== PROCESS ANALYTICS ====================

  async runProcessAnalytics(dto: CreateProcessAnalyticsDto): Promise<ProcessAnalyticsEntity> {
    const eventLog = await this.getEventLog(dto.eventLogId);

    const analytics = this.analyticsRepository.create({
      ...dto,
      configuration: dto.configuration.configuration,
      results: {},
      visualizations: [],
      executedAt: new Date(),
    });

    const saved = await this.analyticsRepository.save(analytics);

    // Run analytics asynchronously
    this.executeAnalytics(saved.id, eventLog, dto.analysisType, dto.configuration.configuration);

    this.eventEmitter.emit('analytics.started', {
      analyticsId: saved.id,
      eventLogId: eventLog.id,
      type: dto.analysisType,
    });

    this.logger.log(`Started process analytics: ${saved.name} (${saved.id}) - ${dto.analysisType}`);
    return saved;
  }

  private async executeAnalytics(
    analyticsId: string,
    eventLog: EventLogEntity,
    analysisType: string,
    configuration: any
  ): Promise<void> {
    try {
      const analytics = await this.analyticsRepository.findOne({ where: { id: analyticsId } });

      let results: any = {};
      let visualizations: any[] = [];

      switch (analysisType) {
        case 'performance':
          ({ results, visualizations } = await this.analyzePerformance(eventLog, configuration));
          break;
        case 'bottleneck':
          ({ results, visualizations } = await this.analyzeBottlenecks(eventLog, configuration));
          break;
        case 'rework':
          ({ results, visualizations } = await this.analyzeRework(eventLog, configuration));
          break;
        case 'compliance':
          ({ results, visualizations } = await this.analyzeCompliance(eventLog, configuration));
          break;
        case 'resource':
          ({ results, visualizations } = await this.analyzeResources(eventLog, configuration));
          break;
        case 'variant':
          ({ results, visualizations } = await this.analyzeVariants(eventLog, configuration));
          break;
        case 'social_network':
          ({ results, visualizations } = await this.analyzeSocialNetwork(eventLog, configuration));
          break;
        case 'decision_point':
          ({ results, visualizations } = await this.analyzeDecisionPoints(eventLog, configuration));
          break;
        case 'predictive':
          ({ results, visualizations } = await this.analyzePredictive(eventLog, configuration));
          break;
        case 'root_cause':
          ({ results, visualizations } = await this.analyzeRootCause(eventLog, configuration));
          break;
      }

      analytics.results = results;
      analytics.visualizations = visualizations;
      analytics.executedAt = new Date();
      await this.analyticsRepository.save(analytics);

      this.eventEmitter.emit('analytics.completed', {
        analyticsId,
        type: analysisType,
      });

      this.logger.log(`Process analytics completed: ${analyticsId}`);
    } catch (error) {
      this.logger.error(`Process analytics failed: ${analyticsId}: ${error.message}`);
    }
  }

  private async analyzePerformance(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    const variants = await this.variantRepository.find({
      where: { eventLogId: eventLog.id },
      order: { frequency: 'DESC' },
    });

    const results = {
      avgCycleTime: eventLog.statistics?.avgCaseDuration || 0,
      medianCycleTime: eventLog.statistics?.medianCaseDuration || 0,
      minCycleTime: eventLog.statistics?.minCaseDuration || 0,
      maxCycleTime: eventLog.statistics?.maxCaseDuration || 0,
      throughput: eventLog.statistics?.totalCases || 0,
      activityPerformance: variants.flatMap(v =>
        v.transitions?.map(t => ({
          activity: `${t.from} -> ${t.to}`,
          avgDuration: t.avgDuration,
          frequency: t.frequency,
        })) || []
      ).sort((a, b) => b.avgDuration - a.avgDuration).slice(0, 20),
    };

    const visualizations = [
      {
        type: 'chart',
        config: { type: 'bar', title: 'Activity Duration' },
        data: results.activityPerformance.slice(0, 10),
      },
    ];

    return { results, visualizations };
  }

  private async analyzeBottlenecks(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    const variants = await this.variantRepository.find({
      where: { eventLogId: eventLog.id },
    });

    const avgCycleTime = eventLog.statistics?.avgCaseDuration || 0;

    const bottlenecks = variants
      .flatMap(v => v.transitions?.map(t => ({
        activity: `${t.from} -> ${t.to}`,
        avgDuration: t.avgDuration || 0,
        frequency: t.frequency,
        impact: (t.avgDuration || 0) * t.frequency,
      })) || [])
      .sort((a, b) => b.impact - a.impact)
      .slice(0, 10);

    const results = {
      avgCycleTime,
      bottlenecks,
      totalBottleneckImpact: bottlenecks.reduce((sum, b) => sum + b.impact, 0),
    };

    return { results, visualizations: [] };
  }

  private async analyzeRework(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    const variants = await this.variantRepository.find({
      where: { eventLogId: eventLog.id },
    });

    const reworkActivities = new Map<string, number>();

    for (const variant of variants) {
      const activities = variant.activities;
      for (let i = 0; i < activities.length; i++) {
        for (let j = i + 1; j < activities.length; j++) {
          if (activities[i] === activities[j]) {
            reworkActivities.set(activities[i], (reworkActivities.get(activities[i]) || 0) + variant.frequency);
          }
        }
      }
    }

    const results = {
      reworkActivities: Array.from(reworkActivities.entries())
        .map(([activity, count]) => ({ activity, count }))
        .sort((a, b) => b.count - a.count),
      totalReworkCases: Array.from(reworkActivities.values()).reduce((a, b) => a + b, 0),
    };

    return { results, visualizations: [] };
  }

  private async analyzeCompliance(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    // Check against process models
    const models = await this.processModelRepository.find({
      where: { eventLogId: eventLog.id, status: In([ProcessModelStatus.VALIDATED, ProcessModelStatus.DEPLOYED]) },
    });

    const results = {
      modelsChecked: models.length,
      complianceChecks: [],
    };

    return { results, visualizations: [] };
  }

  private async analyzeResources(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    const variants = await this.variantRepository.find({
      where: { eventLogId: eventLog.id },
    });

    const resourceWorkload = new Map<string, { cases: number; activities: Set<string> }>();

    for (const variant of variants) {
      for (const resource of variant.resources || []) {
        if (!resourceWorkload.has(resource)) {
          resourceWorkload.set(resource, { cases: 0, activities: new Set() });
        }
        const workload = resourceWorkload.get(resource)!;
        workload.cases += variant.frequency;
        for (const activity of variant.activities) {
          workload.activities.add(activity);
        }
      }
    }

    const results = {
      resourceWorkload: Array.from(resourceWorkload.entries()).map(([resource, data]) => ({
        resource,
        cases: data.cases,
        uniqueActivities: data.activities.size,
      })).sort((a, b) => b.cases - a.cases),
    };

    return { results, visualizations: [] };
  }

  private async analyzeVariants(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    const variants = await this.variantRepository.find({
      where: { eventLogId: eventLog.id },
      order: { frequency: 'DESC' },
    });

    const results = {
      totalVariants: variants.length,
      topVariants: variants.slice(0, 20).map(v => ({
        variantId: v.variantId,
        activities: v.activities,
        frequency: v.frequency,
        percentage: v.percentage,
        avgDuration: v.avgDuration,
      })),
      coverage: variants.slice(0, 5).reduce((sum, v) => sum + v.percentage, 0),
    };

    return { results, visualizations: [] };
  }

  private async analyzeSocialNetwork(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    const variants = await this.variantRepository.find({
      where: { eventLogId: eventLog.id },
    });

    const handoffs = new Map<string, Map<string, number>>();

    for (const variant of variants) {
      for (const resource of variant.resources || []) {
        if (!handoffs.has(resource)) {
          handoffs.set(resource, new Map());
        }
      }
    }

    // Simplified - would need actual case-level data for proper handoff analysis
    const results = {
      resources: Array.from(handoffs.keys()),
      handoffs: [],
    };

    return { results, visualizations: [] };
  }

  private async analyzeDecisionPoints(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    const variants = await this.variantRepository.find({
      where: { eventLogId: eventLog.id },
    });

    const decisionPoints = new Map<string, Set<string>>();

    for (const variant of variants) {
      const activities = variant.activities;
      for (let i = 0; i < activities.length - 1; i++) {
        const key = activities[i];
        if (!decisionPoints.has(key)) {
          decisionPoints.set(key, new Set());
        }
        decisionPoints.get(key)!.add(activities[i + 1]);
      }
    }

    const results = {
      decisionPoints: Array.from(decisionPoints.entries())
        .filter(([, nextActivities]) => nextActivities.size > 1)
        .map(([activity, nextActivities]) => ({
          activity,
          nextActivities: Array.from(nextActivities),
          branchingFactor: nextActivities.size,
        }))
        .sort((a, b) => b.branchingFactor - a.branchingFactor),
    };

    return { results, visualizations: [] };
  }

  private async analyzePredictive(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    // Placeholder for predictive analytics
    const results = {
      predictionModels: [],
      accuracy: 0,
    };

    return { results, visualizations: [] };
  }

  private async analyzeRootCause(eventLog: EventLogEntity, configuration: any): Promise<{ results: any; visualizations: any[] }> {
    // Placeholder for root cause analysis
    const results = {
      rootCauses: [],
    };

    return { results, visualizations: [] };
  }

  // ==================== QUERY ====================

  async queryEventLog(eventLogId: string, query: ProcessQueryDto): Promise<any> {
    const eventLog = await this.getEventLog(eventLogId);

    // This would query the actual event data
    // For now, return variant information
    const qb = this.variantRepository.createQueryBuilder('v')
      .where('v.eventLogId = :eventLogId', { eventLogId });

    if (query.activities?.length) {
      qb.andWhere('v.activities && :activities', { activities: query.activities });
    }

    if (query.resources?.length) {
      qb.andWhere('v.resources && :resources', { resources: query.resources });
    }

    const variants = await qb
      .skip(query.offset || 0)
      .take(query.limit || 100)
      .getMany();

    return {
      eventLogId,
      totalVariants: await qb.getCount(),
      variants: variants.map(v => ({
        variantId: v.variantId,
        activities: v.activities,
        frequency: v.frequency,
        percentage: v.percentage,
        avgDuration: v.avgDuration,
        resources: v.resources,
      })),
    };
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldEventLogs(): Promise<void> {
    this.logger.debug('Cleaning up old archived event logs');

    const retentionDays = this.configService.get('EVENT_LOG_RETENTION_DAYS', 90);
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.eventLogRepository
      .createQueryBuilder()
      .update()
      .set({ deletedAt: new Date() })
      .where('status = :status', { status: EventLogStatus.ARCHIVED })
      .andWhere('updatedAt < :cutoff', { cutoff })
      .execute();

    this.logger.log(`Archived ${result.affected || 0} old event logs`);
  }
}