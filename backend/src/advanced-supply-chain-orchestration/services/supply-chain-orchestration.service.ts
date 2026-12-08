import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  SupplyChainOrchestrationJob,
  SupplyChainConnection,
  SupplyChainNode,
  OrchestrationExecution,
  ExecutionStep,
  ResourceAllocation,
  SupplyChainSnapshot,
  ForecastInput,
  OptimizationResult,
  OrchestrationStatus,
} from '../entities';

import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';
import { ForecastingService } from '../../forecasting/forecasting.service';
import { InventoryService } from '../../inventory/inventory.service';
import { ProcurementService } from '../../procurement/procurement.service';

import {
  CreateOrchestrationJobDto,
  ExecuteOrchestrationJobDto,
  OrchestrationJobFilterDto,
  CreateSupplyChainNodeDto,
  CreateSupplyChainConnectionDto,
  OptimizeSupplyChainDto,
  DisruptionAssessmentDto,
} from '../dto';

import { SupplyChainOrchestrationUtils } from '../utils';

@Injectable()
export class SupplyChainOrchestrationService {
  private readonly logger = new Logger(SupplyChainOrchestrationService.name);

  constructor(
    @InjectRepository(SupplyChainOrchestrationJob)
    private readonly jobRepo: Repository<SupplyChainOrchestrationJob>,
    @InjectRepository(SupplyChainConnection)
    private readonly connectionRepo: Repository<SupplyChainConnection>,
    @InjectRepository(SupplyChainNode)
    private readonly nodeRepo: Repository<SupplyChainNode>,
    @InjectRepository(OrchestrationExecution)
    private readonly executionRepo: Repository<OrchestrationExecution>,
    @InjectRepository(ExecutionStep)
    private readonly stepRepo: Repository<ExecutionStep>,
    @InjectRepository(ResourceAllocation)
    private readonly allocationRepo: Repository<ResourceAllocation>,
    @InjectRepository(SupplyChainSnapshot)
    private readonly snapshotRepo: Repository<SupplyChainSnapshot>,
    @InjectRepository(ForecastInput)
    private readonly forecastInputRepo: Repository<ForecastInput>,
    @InjectRepository(OptimizationResult)
    private readonly optimizationRepo: Repository<OptimizationResult>,
    
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly forecastingService: ForecastingService,
    private readonly inventoryService: InventoryService,
    private readonly procurementService: ProcurementService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  // ==================== ORCHESTRATION JOBS ====================

  async createJob(
    organizationId: string,
    userId: string,
    dto: CreateOrchestrationJobDto,
  ): Promise<SupplyChainOrchestrationJob> {
    const job = this.jobRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description,
      job_type: dto.jobType,
      configuration: dto.configuration ? {
        time_horizon_days: dto.configuration.timeHorizonDays,
        decision_frequency: dto.configuration.decisionFrequency as 'daily' | 'weekly' | 'biweekly' | 'monthly',
        optimization_goal: dto.configuration.optimizationGoal,
        constraints: dto.configuration.constraints || {},
        simulation_runs: dto.configuration.simulationRuns,
        confidence_level: dto.configuration.confidenceLevel,
      } : undefined,
      triggers: dto.triggers || [{ type: 'manual' }],
      created_by_id: userId,
      status: OrchestrationStatus.DRAFT,
    });

    const saved = await this.jobRepo.save(job);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'supply_chain_orchestration.job_created',
      entityType: 'supply_chain_orchestration_job',
      entityId: saved.id,
      metadata: { job_type: dto.jobType, name: dto.name },
    });

    return saved;
  }

  async listJobs(
    organizationId: string,
    filters?: OrchestrationJobFilterDto,
  ): Promise<{ items: SupplyChainOrchestrationJob[]; total: number }> {
    const query = this.jobRepo
      .createQueryBuilder('job')
      .where('job.organization_id = :organizationId', { organizationId });

    if (filters?.jobType) {
      query.andWhere('job.job_type = :jobType', { jobType: filters.jobType });
    }
    if (filters?.status) {
      query.andWhere('job.status = :status', { status: filters.status });
    }
    if (filters?.fromDate) {
      query.andWhere('job.created_at >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters?.toDate) {
      query.andWhere('job.created_at <= :toDate', { toDate: filters.toDate });
    }

    const [items, total] = await query
      .orderBy('job.created_at', 'DESC')
      .getManyAndCount();

    return { items, total };
  }

  async getJob(
    organizationId: string,
    jobId: string,
  ): Promise<SupplyChainOrchestrationJob> {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: organizationId },
      relations: ['created_by', 'last_run_by'],
    });

    if (!job) {
      throw new NotFoundException('Orchestration job not found');
    }

    return job;
  }

  async updateJob(
    organizationId: string,
    jobId: string,
    userId: string,
    updates: Partial<CreateOrchestrationJobDto>,
  ): Promise<SupplyChainOrchestrationJob> {
    const job = await this.getJob(organizationId, jobId);

    if (job.status === OrchestrationStatus.RUNNING || job.status === OrchestrationStatus.COMPLETED) {
      throw new BadRequestException('Cannot update a job that is running or completed');
    }

    if (updates.name) job.name = updates.name;
    if (updates.description) job.description = updates.description;
    if (updates.configuration) {
      job.configuration = {
        ...job.configuration,
        time_horizon_days: updates.configuration.timeHorizonDays ?? job.configuration?.time_horizon_days,
        decision_frequency: (updates.configuration.decisionFrequency as any) ?? job.configuration?.decision_frequency,
        optimization_goal: updates.configuration.optimizationGoal ?? job.configuration?.optimization_goal,
        constraints: updates.configuration.constraints ?? job.configuration?.constraints,
        simulation_runs: updates.configuration.simulationRuns ?? job.configuration?.simulation_runs,
        confidence_level: updates.configuration.confidenceLevel ?? job.configuration?.confidence_level,
      };
    }

    const saved = await this.jobRepo.save(job);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'supply_chain_orchestration.job_updated',
      entityType: 'supply_chain_orchestration_job',
      entityId: saved.id,
    });

    return saved;
  }

  async deleteJob(
    organizationId: string,
    jobId: string,
    userId: string,
  ): Promise<void> {
    const job = await this.getJob(organizationId, jobId);

    if (job.status === OrchestrationStatus.RUNNING) {
      throw new BadRequestException('Cannot delete a job that is running');
    }

    await this.jobRepo.remove(job);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'supply_chain_orchestration.job_deleted',
      entityType: 'supply_chain_orchestration_job',
      entityId: jobId,
    });
  }

  // ==================== NODE MANAGEMENT ====================

  async createNode(
    organizationId: string,
    userId: string,
    dto: CreateSupplyChainNodeDto,
  ): Promise<SupplyChainNode> {
    const node = this.nodeRepo.create({
      organization_id: organizationId,
      name: dto.name,
      node_type: dto.nodeType,
      external_id: dto.externalId,
      location: dto.location,
      capabilities: (dto.capabilities || []).map((c) => ({
        production_capacity: c.capacity,
        production_uom: c.uom,
        min_order_qty: 0,
        lead_time_days_min: c.leadTimeDays,
        lead_time_days_max: c.leadTimeDays,
        quality_rating: c.qualityRating,
        sustainability_score: c.sustainabilityScore,
        financial_health: 100,
        risk_score: 0,
      })),
      attributes: dto.attributes,
      supplier_profile_id: dto.supplierProfileId,
      created_by_id: userId,
    });

    const saved = await this.nodeRepo.save(node);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'supply_chain_orchestration.node_created',
      entityType: 'supply_chain_node',
      entityId: saved.id,
      metadata: { node_type: dto.nodeType, name: dto.name },
    });

    return saved;
  }

  async listNodes(
    organizationId: string,
    filters?: { nodeType?: string; isActive?: boolean },
  ): Promise<SupplyChainNode[]> {
    const query = this.nodeRepo
      .createQueryBuilder('node')
      .where('node.organization_id = :organizationId', { organizationId });

    if (filters?.nodeType) {
      query.andWhere('node.node_type = :nodeType', { nodeType: filters.nodeType });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('node.is_active = :isActive', { isActive: filters.isActive });
    }

    return query.orderBy('node.name', 'ASC').getMany();
  }

  async getNode(
    organizationId: string,
    nodeId: string,
  ): Promise<SupplyChainNode> {
    const node = await this.nodeRepo.findOne({
      where: { id: nodeId, organization_id: organizationId },
    });

    if (!node) {
      throw new NotFoundException('Supply chain node not found');
    }

    return node;
  }

  async updateNode(
    organizationId: string,
    nodeId: string,
    userId: string,
    updates: Partial<CreateSupplyChainNodeDto>,
  ): Promise<SupplyChainNode> {
    const node = await this.getNode(organizationId, nodeId);

    if (updates.name) node.name = updates.name;
    if (updates.nodeType) node.node_type = updates.nodeType;
    if (updates.externalId) node.external_id = updates.externalId;
    if (updates.location) node.location = updates.location;
    if (updates.capabilities) {
      node.capabilities = updates.capabilities.map((c) => ({
        production_capacity: c.capacity,
        production_uom: c.uom,
        min_order_qty: 0,
        lead_time_days_min: c.leadTimeDays,
        lead_time_days_max: c.leadTimeDays,
        quality_rating: c.qualityRating,
        sustainability_score: c.sustainabilityScore,
        financial_health: 100,
        risk_score: 0,
      }));
    }
    if (updates.attributes) node.attributes = updates.attributes;

    const saved = await this.nodeRepo.save(node);

    return saved;
  }

  async deleteNode(
    organizationId: string,
    nodeId: string,
  ): Promise<void> {
    await this.getNode(organizationId, nodeId);
    await this.nodeRepo.softDelete({ id: nodeId, organization_id: organizationId });
  }

  // ==================== CONNECTIONS ====================

  async createConnection(
    organizationId: string,
    userId: string,
    dto: CreateSupplyChainConnectionDto,
  ): Promise<SupplyChainConnection> {
    // Verify nodes exist
    const [sourceNode, targetNode] = await Promise.all([
      this.getNode(organizationId, dto.sourceNodeId),
      this.getNode(organizationId, dto.targetNodeId),
    ]);

    if (!sourceNode || !targetNode) {
      throw new BadRequestException('Source and target nodes must exist');
    }

    const connection = this.connectionRepo.create({
      organization_id: organizationId,
      source_node_id: dto.sourceNodeId,
      target_node_id: dto.targetNodeId,
      connection_type: dto.connectionType,
      properties: dto.properties,
    });

    const saved = await this.connectionRepo.save(connection);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'supply_chain_orchestration.connection_created',
      entityType: 'supply_chain_connection',
      entityId: saved.id,
    });

    return saved;
  }

  async listConnections(
    organizationId: string,
    filters?: { sourceNodeId?: string; targetNodeId?: string; connectionType?: string },
  ): Promise<SupplyChainConnection[]> {
    const query = this.connectionRepo
      .createQueryBuilder('conn')
      .where('conn.organization_id = :organizationId', { organizationId });

    if (filters?.sourceNodeId) {
      query.andWhere('conn.source_node_id = :sourceNodeId', { sourceNodeId: filters.sourceNodeId });
    }
    if (filters?.targetNodeId) {
      query.andWhere('conn.target_node_id = :targetNodeId', { targetNodeId: filters.targetNodeId });
    }
    if (filters?.connectionType) {
      query.andWhere('conn.connection_type = :connectionType', { connectionType: filters.connectionType });
    }

    return query.getMany();
  }

  // ==================== ORCHESTRATION EXECUTION ====================

  async executeJob(
    organizationId: string,
    jobId: string,
    userId: string,
    dto?: ExecuteOrchestrationJobDto,
  ): Promise<OrchestrationExecution> {
    const job = await this.getJob(organizationId, jobId);

    if (job.status === OrchestrationStatus.RUNNING) {
      throw new BadRequestException('Job is already running');
    }

    // Update job status
    job.status = OrchestrationStatus.RUNNING;
    job.last_run_by_id = userId;
    job.started_at = new Date();
    await this.jobRepo.save(job);

    // Create execution record
    const execution = this.executionRepo.create({
      organization_id: organizationId,
      job_id: jobId,
      status: OrchestrationStatus.RUNNING,
      started_at: new Date(),
      input_state: {
        parameters: dto?.parameters || {},
        runMode: dto?.runMode || 'simulation',
      },
    });

    const savedExecution = await this.executionRepo.save(execution);

    // Execute orchestration asynchronously
    this.executeOrchestrationLogic(organizationId, jobId, savedExecution.id, userId).catch(error => {
      this.logger.error(`Orchestration execution failed: ${error.message}`, error);
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'supply_chain_orchestration.job_started',
      entityType: 'supply_chain_orchestration_job',
      entityId: jobId,
      metadata: { execution_id: savedExecution.id },
    });

    return savedExecution;
  }

  private async executeOrchestrationLogic(
    organizationId: string,
    jobId: string,
    executionId: string,
    userId: string,
  ): Promise<void> {
    const steps: ExecutionStep[] = [];
    const startTime = Date.now();

    try {
      // Step 1: Gather current state
      const step1 = this.stepRepo.create({
        execution_id: executionId,
        step_number: 1,
        step_type: 'gather_state',
        status: 'processing',
        started_at: new Date(),
      });
      await this.stepRepo.save(step1);

      const [jobs, nodes, connections] = await Promise.all([
        this.jobRepo.find({ where: { organization_id: organizationId } }),
        this.nodeRepo.find({ where: { organization_id: organizationId, is_active: true } }),
        this.connectionRepo.find({ where: { organization_id: organizationId, is_active: true } }),
      ]);
      const job = jobs.find((j) => j.id === jobId);

      // Step 2: Generate forecasts
      const step2 = this.stepRepo.create({
        execution_id: executionId,
        step_number: 2,
        step_type: 'generate_forecasts',
        status: 'processing',
        started_at: new Date(),
      });
      await this.stepRepo.save(step2);

      // Step 3: Optimize
      const step3 = this.stepRepo.create({
        execution_id: executionId,
        step_number: 3,
        step_type: 'optimize',
        status: 'processing',
        started_at: new Date(),
      });
      await this.stepRepo.save(step3);

      const recommendations = await this.generateRecommendations(
        organizationId,
        nodes,
        connections,
        job.configuration?.optimization_goal || 'cost',
      );

      // Step 4: Complete
      const completedAt = new Date();
      const executionTimeMs = Date.now() - startTime;

      await this.stepRepo.save({
        execution_id: executionId,
        step_number: 4,
        step_type: 'complete',
        status: 'completed',
        completed_at: completedAt,
      });

      // Update execution
      await this.executionRepo.update(executionId, {
        status: OrchestrationStatus.COMPLETED,
        completed_at: completedAt,
        output_state: { recommendations },
        performance_metrics: {
          execution_time_ms: executionTimeMs,
          iterations: 1,
          convergence_score: 100,
          objective_value: 0,
        },
      });

      // Update job
      await this.jobRepo.update(jobId, {
        status: OrchestrationStatus.COMPLETED,
        completed_at: completedAt,
      });

      // Notify
      await this.notificationsService.createNotification({
        userId,
        type: 'orchestration_completed',
        title: 'Supply Chain Orchestration Completed',
        body: `Job "${(await this.jobRepo.findOne({ where: { id: jobId } }))?.name}" completed with ${recommendations.length} recommendations`,
        priority: 'normal',
        action_data: { organizationId, jobId, executionId, recommendations_count: recommendations.length },
      });

      // Emit event
      this.eventEmitter.emit('supply_chain.orchestration_completed', {
        organizationId,
        jobId,
        executionId,
        userId,
        recommendations,
      });

    } catch (error) {
      // Update execution with error
      await this.executionRepo.update(executionId, {
        status: OrchestrationStatus.FAILED,
        completed_at: new Date(),
        error_details: { message: error.message, stack: error.stack },
      });

      await this.jobRepo.update(jobId, {
        status: OrchestrationStatus.FAILED,
        completed_at: new Date(),
      });

      await this.auditService.log({
        organizationId,
        userId,
        action: 'supply_chain_orchestration.job_failed',
        entityType: 'supply_chain_orchestration_job',
        entityId: jobId,
        metadata: { error: error.message },
      });

      throw error;
    }
  }

  async generateRecommendations(
    organizationId: string,
    nodes: SupplyChainNode[],
    connections: SupplyChainConnection[],
    goal: 'cost' | 'speed' | 'sustainability' | 'risk' | 'balance',
  ): Promise<Array<{
    priority: 'high' | 'medium' | 'low';
    actionType: string;
    target: string;
    expectedImpact: number;
    confidence: number;
    actionDetails: Record<string, any>;
  }>> {
    const recommendations: any[] = [];

    // Cost optimization
    if (goal === 'cost') {
      // Find high-cost connections
      connections.forEach(conn => {
        const props = conn.properties as any;
        if (props?.costPerUnit && props.costPerUnit > 1) {
          recommendations.push({
            priority: 'high',
            actionType: 're_evaluate_supplier',
            target: conn.id,
            expectedImpact: props.costPerUnit * 10,
            confidence: 0.85,
            actionDetails: {
              reason: 'High transport cost detected',
              suggested_action: 'Negotiate better rates or find alternative routes',
            },
          });
        }
      });
    }

    // Speed optimization
    if (goal === 'speed') {
      connections.forEach(conn => {
        const props = conn.properties as any;
        if (props?.leadTimeDays > 5) {
          recommendations.push({
            priority: 'medium',
            actionType: 'optimize_lead_time',
            target: conn.id,
            expectedImpact: props.leadTimeDays * 12,
            confidence: 0.75,
            actionDetails: {
              reason: 'Long lead time detected',
              suggested_action: 'Express shipping or local sourcing',
            },
          });
        }
      });
    }

    // Risk mitigation
    const riskNodes = nodes.filter(n => {
      const caps = n.capabilities?.[0];
      return (caps?.risk_score ?? 50) > 70;
    });

    riskNodes.forEach(node => {
      recommendations.push({
        priority: 'high',
        actionType: 'risk_mitigation',
        target: node.id,
        expectedImpact: 20,
        confidence: 0.9,
        actionDetails: {
          reason: 'High risk supplier detected',
          suggested_action: 'Develop backup plan or alternative supplier',
        },
      });
    });

    return recommendations;
  }

  async getExecution(
    organizationId: string,
    executionId: string,
  ): Promise<OrchestrationExecution> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId, organization_id: organizationId },
      relations: ['job'],
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    return execution;
  }

  async listExecutions(
    organizationId: string,
    jobId?: string,
    status?: OrchestrationStatus,
  ): Promise<OrchestrationExecution[]> {
    const query = this.executionRepo
      .createQueryBuilder('exec')
      .where('exec.organization_id = :organizationId', { organizationId });

    if (jobId) {
      query.andWhere('exec.job_id = :jobId', { jobId });
    }
    if (status) {
      query.andWhere('exec.status = :status', { status });
    }

    return query.orderBy('exec.started_at', 'DESC').getMany();
  }

  // ==================== OPTIMIZATION ====================

  async optimizeSupplyChain(
    organizationId: string,
    userId: string,
    dto: OptimizeSupplyChainDto,
  ): Promise<OptimizationResult> {
    const nodes = await this.listNodes(organizationId);
    const connections = await this.listConnections(organizationId);

    // Run optimization
    const recommendations = await this.generateRecommendations(
      organizationId,
      nodes,
      connections,
      dto.goal,
    );

    const optimization = this.optimizationRepo.create({
      organization_id: organizationId,
      job_id: '',
      optimization_goal: dto.goal,
      solution: { recommendations, nodes: nodes.length, connections: connections.length },
      metrics: {
        objective_value: recommendations.reduce((sum, r) => sum + r.expectedImpact, 0),
        iterations: 1,
        solve_time_ms: Date.now(),
        status: 'optimal',
      },
    });

    const saved = await this.optimizationRepo.save(optimization);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'supply_chain_orchestration.optimized',
      entityType: 'optimization_result',
      entityId: saved.id,
    });

    return saved;
  }

  // ==================== DISRUPTION MANAGEMENT ====================

  async assessDisruption(
    organizationId: string,
    userId: string,
    dto: DisruptionAssessmentDto,
  ): Promise<{
    impact: any;
    mitigationRecommendations: any[];
    recommendedActions: any[];
  }> {
    const nodes = await this.listNodes(organizationId);
    const disruptions: DisruptionScenario[] = [
      {
        affectedNodes: dto.affectedNodes,
        maxHops: 2,
        propagation: {
          probability: dto.disruptionType === 'weather' ? 0.3 : 0.1,
          maxHops: 2,
        },
        recoveryTimeHours: dto.recoveryTimeDays ? dto.recoveryTimeDays * 24 : 24,
      },
    ];

    const networkNodes = nodes.map(n => ({
      id: n.id,
      name: n.name,
      type: n.node_type,
      processingTime: n.capabilities?.[0]?.lead_time_days_max ?? 1,
      capacity: n.capabilities?.[0]?.production_capacity ?? 0,
    }));

    const impact = disruptions.map(d =>
      SupplyChainOrchestrationUtils.generateDisruptionScenario(networkNodes, d)
    );

    const recommendedActions = impact.flatMap(i =>
      i.affectedNodes.map(nodeId => ({
        action: 'activate_contingency_plan',
        target: nodeId,
        priority: 'high',
        estimatedTime: 4,
      }))
    );

    return {
      impact: impact[0],
      mitigationRecommendations: [
        {
          riskFactor: dto.disruptionType,
          recommendedAction: 'Develop backup suppliers',
          expectedRiskReduction: 30,
          implementationEffort: 2,
          costEstimate: 5000,
        },
      ],
      recommendedActions,
    };
  }

  // ==================== SNAPSHOTS ====================

  async createSnapshot(
    organizationId: string,
    userId: string,
    snapshotType: 'state' | 'model' | 'hierarchy' | 'performance',
  ): Promise<SupplyChainSnapshot> {
    const nodes = await this.listNodes(organizationId);
    const connections = await this.listConnections(organizationId);

    const snapshot = this.snapshotRepo.create({
      organization_id: organizationId,
      snapshot_type: snapshotType,
      data: {
        nodes: nodes.map(n => ({
          id: n.id,
          name: n.name,
          type: n.node_type,
          capacity: n.capabilities?.[0]?.production_capacity || 0,
        })),
        connections: connections.map(c => ({
          id: c.id,
          source: c.source_node_id,
          target: c.target_node_id,
          type: c.connection_type,
        })),
      },
      metadata: {
        version: '1.0',
        model_type: snapshotType,
        created_by: userId,
      },
    });

    const saved = await this.snapshotRepo.save(snapshot);

    return saved;
  }

  // ==================== KPI COLLECTION ====================

  async collectKPIs(organizationId: string): Promise<KPICollection> {
    const jobs = await this.jobRepo.count({ where: { organization_id: organizationId } });
    const nodes = await this.nodeRepo.count({ where: { organization_id: organizationId, is_active: true } });
    const connections = await this.connectionRepo.count({ where: { organization_id: organizationId, is_active: true } });

    const executions = await this.executionRepo.find({
      where: { organization_id: organizationId },
      order: { started_at: 'DESC' },
      take: 10,
    });

    const kpis: SupplyChainKPIs[] = [
      {
        name: 'active_orchestration_jobs',
        value: jobs,
        unit: 'count',
        target: 10,
        status: jobs <= 10 ? 'on_target' : 'above_target',
        trend: 'stable',
      },
      {
        name: 'network_nodes_active',
        value: nodes,
        unit: 'count',
        target: 50,
        status: nodes < 50 ? 'below_target' : 'on_target',
        trend: 'improving',
      },
      {
        name: 'avg_execution_time',
        value: executions.length > 0 
          ? executions.reduce((sum, e) => sum + (e.performance_metrics as any)?.execution_time_ms || 0, 0) / executions.length
          : 0,
        unit: 'milliseconds',
        target: 30000,
        status: executions.length > 0 
          ? ((executions.reduce((sum, e) => sum + (e.performance_metrics as any)?.execution_time_ms || 0, 0) / executions.length) < 30000 
            ? 'on_target' : 'above_target')
          : 'on_target',
        trend: 'stable',
      },
    ];

    return {
      organizationId,
      period: new Date().toISOString().slice(0, 7),
      kpis,
      benchmarks: [],
      recommendations: kpis.map(kpi => ({
        kpiName: kpi.name,
        recommendation: kpi.status === 'below_target' ? `Increase ${kpi.name}` : 'Maintain current performance',
        priority: kpi.status === 'below_target' ? 'high' : 'low',
        estimatedImpact: { kpiImprovement: 10, costBenefit: 100 },
        actions: ['Review process', 'Allocate resources'],
      })),
    };
  }
}

interface DisruptionScenario {
  affectedNodes: string[];
  maxHops?: number;
  propagation?: {
    maxHops: number;
    probability: number;
  };
  recoveryTimeHours?: number;
}

export interface KPICollection {
  organizationId: string;
  period: string;
  kpis: SupplyChainKPIs[];
  benchmarks: BenchmarkData[];
  recommendations: KPIRecommendations[];
}

export interface SupplyChainKPIs {
  name: string;
  value: number;
  unit: string;
  target: number;
  status: 'on_target' | 'below_target' | 'above_target' | 'critical';
  trend: 'improving' | 'stable' | 'declining';
  industryBenchmark?: number;
  yearOverYearChange?: number;
}

export interface BenchmarkData {
  category: string;
  metric: string;
  industryAverage: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  yourValue: number;
  percentile: number;
  improvementOpportunity?: number;
}

export interface KPIRecommendations {
  kpiName: string;
  recommendation: string;
  priority: 'high' | 'medium' | 'low';
  estimatedImpact: {
    kpiImprovement: number;
    costBenefit: number;
  };
  actions: string[];
}