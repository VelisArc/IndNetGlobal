import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { EnterpriseIntegrationBusService } from '../enterprise-integration-bus/enterprise-integration-bus.service';
import { ProcessEventLog } from './entities/process-event-log.entity';
import { ProcessModel } from './entities/process-model.entity';
import { ProcessVariant } from './entities/process-variant.entity';
import { ProcessBottleneck } from './entities/process-bottleneck.entity';
import { ConformanceResult, ConformanceVerdict } from './entities/conformance-result.entity';
import { BottleneckSeverity } from './entities/process-bottleneck.entity';
import { parsePagination } from '../utils/validation.util';

/**
 * Process Mining & Intelligence.
 *
 * Reconstructs how business processes actually execute by ingesting event
 * logs and deriving process models, variants, bottlenecks and conformance
 * results. Capabilities:
 *  - Event log ingestion from domain events / audit / module emitters
 *  - Process discovery (directly-follows graph)
 *  - Variant analysis (frequency, median / p90 duration)
 *  - Bottleneck detection (slow transitions, case impact)
 *  - Conformance checking (observed vs expected trace, fitness score)
 *  - Export of discovered models for workflow/automation tuning
 */
@Injectable()
export class ProcessMiningService {
  private readonly logger = new Logger(ProcessMiningService.name);

  constructor(
    @InjectRepository(ProcessEventLog)
    private readonly eventRepository: Repository<ProcessEventLog>,
    @InjectRepository(ProcessModel)
    private readonly modelRepository: Repository<ProcessModel>,
    @InjectRepository(ProcessVariant)
    private readonly variantRepository: Repository<ProcessVariant>,
    @InjectRepository(ProcessBottleneck)
    private readonly bottleneckRepository: Repository<ProcessBottleneck>,
    @InjectRepository(ConformanceResult)
    private readonly conformanceRepository: Repository<ConformanceResult>,
    private readonly auditService: AuditService,
    private readonly bus: EnterpriseIntegrationBusService,
  ) {}

  /* ------------------------------------------------------------- Event ingestion */

  async ingestEvent(params: {
    organization_id: string;
    case_id: string;
    activity_name: string;
    activity_type?: string;
    resource_user?: string;
    timestamp?: Date | string;
    lifecycle_state?: string;
    attributes?: Record<string, any>;
    actor_user_id?: string;
  }): Promise<ProcessEventLog> {
    const {
      organization_id,
      case_id,
      activity_name,
      activity_type,
      resource_user,
      timestamp,
      lifecycle_state,
      attributes,
      actor_user_id,
    } = params;

    const event = this.eventRepository.create({
      organization_id,
      case_id,
      activity_name,
      activity_type: activity_type || null,
      resource_user: resource_user || null,
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      lifecycle_state: (lifecycle_state || 'completed') as any,
      attributes: attributes || {},
    });
    const saved = await this.eventRepository.save(event);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'pm.event.ingest',
      resource_type: 'pm_event_log',
      resource_id: saved.id,
      metadata: { case_id, activity_name },
    });

    return saved;
  }

  async listEvents(params: {
    organization_id: string;
    case_id?: string;
    activity_name?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: ProcessEventLog[]; total: number }> {
    const { organization_id, case_id, activity_name, page = 1, limit = 50 } = params;
    const where: Record<string, any> = { organization_id };
    if (case_id) where.case_id = case_id;
    if (activity_name) where.activity_name = activity_name;

    const [items, total] = await this.eventRepository.findAndCount({
      where,
      order: { timestamp: 'ASC', created_at: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total };
  }

  /* ------------------------------------------------------------- Process discovery */

  async discoverModel(params: {
    organization_id: string;
    process_scope: string;
    name: string;
    actor_user_id?: string;
  }): Promise<ProcessModel> {
    const { organization_id, process_scope, name, actor_user_id } = params;

    const events = await this.eventRepository.find({
      where: { organization_id },
      order: { timestamp: 'ASC' },
    });

    // Group events by case.
    const byCase = new Map<string, ProcessEventLog[]>();
    for (const event of events) {
      const list = byCase.get(event.case_id) || [];
      list.push(event);
      byCase.set(event.case_id, list);
    }

    // Build directly-follows graph: activity -> { next -> count }.
    const graph: Record<string, Record<string, number>> = {};
    const startCounts: Record<string, number> = {};
    const endCounts: Record<string, number> = {};
    let caseCount = 0;

    const traces: string[][] = [];
    const durations: number[] = [];

    for (const [caseId, caseEvents] of byCase) {
      if (caseEvents.length === 0) continue;
      caseCount++;
      const sorted = caseEvents.slice().sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      const trace = sorted.map((e) => e.activity_name);
      traces.push(trace);

      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      startCounts[first.activity_name] = (startCounts[first.activity_name] || 0) + 1;
      endCounts[last.activity_name] = (endCounts[last.activity_name] || 0) + 1;

      if (last.timestamp && first.timestamp) {
        durations.push((last.timestamp.getTime() - first.timestamp.getTime()) / (1000 * 60 * 60));
      }

      for (let i = 0; i < sorted.length - 1; i++) {
        const from = sorted[i].activity_name;
        const to = sorted[i + 1].activity_name;
        if (!graph[from]) graph[from] = {};
        graph[from][to] = (graph[from][to] || 0) + 1;
      }
    }

    const startActivities = Object.entries(startCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([a]) => a);
    const endActivities = Object.entries(endCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([a]) => a);

    durations.sort((a, b) => a - b);
    const median = durations.length === 0 ? 0 : durations[Math.floor(durations.length / 2)];

    const model = this.modelRepository.create({
      organization_id,
      name,
      process_scope,
      directly_follows_graph: graph,
      start_activities: startActivities,
      end_activities: endActivities,
      case_count: caseCount,
      median_cycle_time_hours: Math.round(median * 100) / 100,
      status: 'active',
      version: 1,
      discovered_at: new Date(),
    });
    const saved = await this.modelRepository.save(model);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'pm.model.discover',
      resource_type: 'pm_process_model',
      resource_id: saved.id,
      metadata: { process_scope, name, case_count: caseCount },
    });

    void this.bus
      .receiveEvent(organization_id, {
        endpoint_id: 'pm.model.discovered',
        event_type: 'pm.model.discovered',
        source_system: 'process-mining',
        payload: { model_id: saved.id, process_scope, name, case_count: caseCount },
      })
      .catch(() => undefined);

    return saved;
  }

  async listModels(organization_id: string): Promise<ProcessModel[]> {
    return this.modelRepository.find({
      where: { organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async getModel(id: string, organization_id: string): Promise<ProcessModel> {
    const model = await this.modelRepository.findOne({ where: { id, organization_id } });
    if (!model) throw new NotFoundException('Process model not found');
    return model;
  }

  /* ------------------------------------------------------------- Variants */

  async computeVariants(params: {
    organization_id: string;
    model_id: string;
    actor_user_id?: string;
  }): Promise<ProcessVariant[]> {
    const { organization_id, model_id, actor_user_id } = params;

    const model = await this.modelRepository.findOne({ where: { id: model_id, organization_id } });
    if (!model) throw new NotFoundException('Process model not found');

    const events = await this.eventRepository.find({
      where: { organization_id },
      order: { timestamp: 'ASC' },
    });

    const byCase = new Map<string, ProcessEventLog[]>();
    for (const event of events) {
      const list = byCase.get(event.case_id) || [];
      list.push(event);
      byCase.set(event.case_id, list);
    }

    const variantMap = new Map<string, { trace: string[]; count: number; durations: number[] }>();
    for (const [caseId, caseEvents] of byCase) {
      const sorted = caseEvents.slice().sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      const trace = sorted.map((e) => e.activity_name);
      const key = trace.join('|');
      const entry = variantMap.get(key) || { trace, count: 0, durations: [] };
      entry.count++;
      if (sorted.length > 1) {
        entry.durations.push(
          (sorted[sorted.length - 1].timestamp.getTime() - sorted[0].timestamp.getTime()) /
            (1000 * 60 * 60),
        );
      }
      variantMap.set(key, entry);
    }

    const totalCases = Math.max(byCase.size, 1);
    const variants: ProcessVariant[] = [];

    for (const [, entry] of variantMap) {
      const durs = entry.durations.slice().sort((a, b) => a - b);
      const median = durs.length === 0 ? 0 : durs[Math.floor(durs.length / 2)];
      const p90 =
        durs.length === 0
          ? 0
          : durs[Math.ceil((durs.length * 90) / 100) - 1] || durs[durs.length - 1] || 0;

      const created = this.variantRepository.create({
        organization_id,
        model_id,
        variant_trace: entry.trace,
        frequency: entry.count,
        median_duration_hours: Math.round(median * 100) / 100,
        p90_duration_hours: Math.round(p90 * 100) / 100,
        percent_of_cases: Math.round((entry.count / totalCases) * 100 * 100) / 100,
        description: entry.trace.join(' → '),
      });
      variants.push(created);
    }

    variants.sort((a, b) => b.frequency - a.frequency);

    // Clear and replace variants for this model.
    await this.variantRepository.delete({ organization_id, model_id });
    const saved = await this.variantRepository.save(variants);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'pm.variants.compute',
      resource_type: 'pm_process_model',
      resource_id: model_id,
      metadata: { variant_count: saved.length, total_cases: totalCases },
    });

    return saved;
  }

  async listVariants(organization_id: string, model_id?: string): Promise<ProcessVariant[]> {
    const where: Record<string, any> = { organization_id };
    if (model_id) where.model_id = model_id;
    return this.variantRepository.find({
      where,
      order: { frequency: 'DESC', percent_of_cases: 'DESC' },
    });
  }

  /* ------------------------------------------------------------- Bottlenecks */

  async detectBottlenecks(params: {
    organization_id: string;
    model_id: string;
    actor_user_id?: string;
    threshold_wait_hours?: number;
  }): Promise<ProcessBottleneck[]> {
    const { organization_id, model_id, actor_user_id, threshold_wait_hours = 4 } = params;

    const model = await this.modelRepository.findOne({ where: { id: model_id, organization_id } });
    if (!model) throw new NotFoundException('Process model not found');

    const events = await this.eventRepository.find({
      where: { organization_id },
      order: { timestamp: 'ASC' },
    });

    const byCase = new Map<string, ProcessEventLog[]>();
    for (const event of events) {
      const list = byCase.get(event.case_id) || [];
      list.push(event);
      byCase.set(event.case_id, list);
    }

    // Collect wait times per (from -> to) transition.
    const waits = new Map<string, { from: string; to: string; times: number[]; count: number }>();
    for (const caseEvents of byCase.values()) {
      const sorted = caseEvents.slice().sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      for (let i = 0; i < sorted.length - 1; i++) {
        const from = sorted[i].activity_name;
        const to = sorted[i + 1].activity_name;
        const waitHours =
          (sorted[i + 1].timestamp.getTime() - sorted[i].timestamp.getTime()) / (1000 * 60 * 60);
        const key = `${from}->${to}`;
        const entry = waits.get(key) || { from, to, times: [], count: 0 };
        entry.times.push(waitHours);
        entry.count++;
        waits.set(key, entry);
      }
    }

    const bottlenecks: ProcessBottleneck[] = [];
    for (const [, entry] of waits) {
      const times = entry.times.slice().sort((a, b) => a - b);
      const medianWait = times.length === 0 ? 0 : times[Math.floor(times.length / 2)];
      if (medianWait < threshold_wait_hours) continue;

      let severity: BottleneckSeverity = 'low';
      if (medianWait >= 48) severity = 'critical';
      else if (medianWait >= 24) severity = 'high';
      else if (medianWait >= 8) severity = 'medium';

      const improvementPotential = Math.max(medianWait - threshold_wait_hours, 0);

      const rootCauseHint =
        medianWait >= 24
          ? `Extended wait between ${entry.from} and ${entry.to} across ${entry.count} cases — review handoffs and approvals.`
          : `Moderate delay between ${entry.from} and ${entry.to}`;

      bottlenecks.push(
        this.bottleneckRepository.create({
          organization_id,
          model_id,
          activity_from: entry.from,
          activity_to: entry.to,
          median_wait_time_hours: Math.round(medianWait * 100) / 100,
          case_count: entry.count,
          severity,
          root_cause_hint: rootCauseHint,
          improvement_potential_hours: Math.round(improvementPotential * 100) / 100,
        }),
      );
    }

    bottlenecks.sort((a, b) => b.median_wait_time_hours - a.median_wait_time_hours);

    await this.bottleneckRepository.delete({ organization_id, model_id });
    const saved = await this.bottleneckRepository.save(bottlenecks);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'pm.bottlenecks.detect',
      resource_type: 'pm_process_model',
      resource_id: model_id,
      metadata: { bottleneck_count: saved.length },
    });

    return saved;
  }

  async listBottlenecks(organization_id: string, model_id?: string): Promise<ProcessBottleneck[]> {
    const where: Record<string, any> = { organization_id };
    if (model_id) where.model_id = model_id;
    return this.bottleneckRepository.find({
      where,
      order: { median_wait_time_hours: 'DESC' },
    });
  }

  /* ------------------------------------------------------------- Conformance */

  async checkConformance(params: {
    organization_id: string;
    model_id: string;
    case_id: string;
    actor_user_id?: string;
  }): Promise<ConformanceResult> {
    const { organization_id, model_id, case_id, actor_user_id } = params;

    const model = await this.modelRepository.findOne({ where: { id: model_id, organization_id } });
    if (!model) throw new NotFoundException('Process model not found');

    const events = await this.eventRepository.find({
      where: { organization_id, case_id },
      order: { timestamp: 'ASC' },
    });
    if (events.length === 0) throw new NotFoundException('No events for case');

    const observed = events.map((e) => e.activity_name);
    const graph = (model.directly_follows_graph || {}) as Record<string, Record<string, number>>;

    const deviations: Record<string, any> = { skipped: [], out_of_order: [], extra: [] };
    let fitness = 100;

    // Expected trace = any path through the graph; here we approximate by
    // validating each directly-follows transition exists in the graph.
    for (let i = 0; i < observed.length - 1; i++) {
      const from = observed[i];
      const to = observed[i + 1];
      const allowed = graph[from] && graph[from][to];
      if (!allowed) {
        deviations.out_of_order.push({ from, to, at: i });
        fitness -= 20;
      }
    }

    // Start / end conformance.
    const startActivities = model.start_activities || [];
    const endActivities = model.end_activities || [];
    if (observed.length > 0) {
      if (startActivities.length && !startActivities.includes(observed[0])) {
        deviations.extra.push({ activity: observed[0], reason: 'not_a_start_activity' });
        fitness -= 10;
      }
      if (endActivities.length && !endActivities.includes(observed[observed.length - 1])) {
        deviations.extra.push({ activity: observed[observed.length - 1], reason: 'not_an_end_activity' });
        fitness -= 10;
      }
    }

    fitness = Math.max(fitness, 0);
    let verdict: ConformanceVerdict = 'conforming';
    if (fitness < 50) verdict = 'non_conforming';
    else if (fitness < 90) verdict = 'partially_conforming';

    const existing = await this.conformanceRepository.findOne({
      where: { organization_id, model_id, case_id },
    });
    if (existing) {
      existing.verdict = verdict;
      existing.fitness_score = fitness;
      existing.deviations = deviations;
      existing.observed_trace = observed;
      existing.expected_trace = startActivities;
      await this.conformanceRepository.save(existing);
      return existing;
    }

    const created = this.conformanceRepository.create({
      organization_id,
      model_id,
      case_id,
      verdict,
      fitness_score: fitness,
      deviations,
      observed_trace: observed,
      expected_trace: startActivities,
    });
    const saved = await this.conformanceRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'pm.conformance.check',
      resource_type: 'pm_conformance_result',
      resource_id: saved.id,
      metadata: { model_id, case_id, verdict, fitness },
    });

    return saved;
  }

  async listConformance(params: {
    organization_id: string;
    model_id?: string;
    verdict?: ConformanceVerdict;
    page?: number;
    limit?: number;
  }): Promise<{ items: ConformanceResult[]; total: number }> {
    const { organization_id, model_id, verdict, page = 1, limit = 50 } = params;
    const where: Record<string, any> = { organization_id };
    if (model_id) where.model_id = model_id;
    if (verdict) where.verdict = verdict;

    const [items, total] = await this.conformanceRepository.findAndCount({
      where,
      order: { fitness_score: 'ASC', created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total };
  }

  /* ------------------------------------------------------------- Metrics */

  async getMetrics(organization_id: string): Promise<{
    total_events: number;
    total_cases: number;
    models: number;
    variants: number;
    bottlenecks: number;
    avg_fitness: number;
  }> {
    const [totalEvents, models, variants, bottlenecks] = await Promise.all([
      this.eventRepository.count({ where: { organization_id } }),
      this.modelRepository.count({ where: { organization_id } }),
      this.variantRepository.count({ where: { organization_id } }),
      this.bottleneckRepository.count({ where: { organization_id } }),
    ]);

    const distinctCases = await this.eventRepository.query(
      `SELECT count(DISTINCT case_id) as c FROM pm_process_event_logs WHERE organization_id = $1`,
      [organization_id],
    );
    const totalCases = Number((distinctCases as any[])[0]?.c || 0);

    const conf = await this.conformanceRepository.find({ where: { organization_id } });
    const avgFitness =
      conf.length === 0 ? 0 : Math.round((conf.reduce((s, r) => s + r.fitness_score, 0) / conf.length) * 100) / 100;

    return {
      total_events: totalEvents,
      total_cases: totalCases,
      models,
      variants,
      bottlenecks,
      avg_fitness: avgFitness,
    };
  }
}
