import {
  Injectable,
  Logger,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';

import { AiAgentMarketplaceService } from '../../ai-agent-marketplace/services/ai-agent-marketplace.service';
import { AiAgentSwarmService } from '../../ai-agent-swarm/services/ai-agent-swarm.service';
import { AdvancedAnalyticsDashboardService } from '../../advanced-analytics-dashboard/services/advanced-analytics-dashboard.service';
import { QuantumOptimizationService } from '../../quantum-optimization/services/quantum-optimization.service';
import { AiAgentOrchestrationService } from '../../ai-agent-orchestration/services/ai-agent-orchestration.service';

import {
  MarketplaceItemType,
  LicenseType,
} from '../../ai-agent-marketplace/entities/ai-agent-marketplace.entity';
import {
  OptimizationProblemType,
  OptimizationAlgorithm,
  QuantumBackendType,
} from '../../quantum-optimization/entities/quantum-optimization.entity';
import { SwarmType, SwarmStatus } from '../../ai-agent-swarm/entities/swarm.entity';
import { JobStatus } from '../../quantum-optimization/entities/quantum-optimization.entity';
import {
  DashboardType,
  WidgetType,
  DataSourceType,
  AlertSeverity,
} from '../../advanced-analytics-dashboard/entities/advanced-analytics-dashboard.entity';

@Injectable()
export class CrossModuleIntelligenceService {
  private readonly logger = new Logger(CrossModuleIntelligenceService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => AiAgentMarketplaceService))
    private readonly marketplaceService: AiAgentMarketplaceService,
    @Inject(forwardRef(() => AiAgentSwarmService))
    private readonly swarmService: AiAgentSwarmService,
    @Inject(forwardRef(() => AdvancedAnalyticsDashboardService))
    private readonly analyticsService: AdvancedAnalyticsDashboardService,
    @Inject(forwardRef(() => QuantumOptimizationService))
    private readonly quantumService: QuantumOptimizationService,
    @Inject(forwardRef(() => AiAgentOrchestrationService))
    private readonly orchestrationService: AiAgentOrchestrationService,
  ) {}

  // ==================== MARKETPLACE-SWARM INTEGRATION ====================

  /**
   * Auto-create swarm from marketplace template
   */
  async createSwarmFromMarketplaceTemplate(
    templateId: string,
    organizationId: string,
    userId: string,
    customizations?: Record<string, any>,
  ) {
    // Get marketplace item
    const item = await this.marketplaceService.getItem(templateId, organizationId);

    if (item.type !== MarketplaceItemType.AGENT_TEMPLATE) {
      throw new Error('Item is not a swarm template');
    }

    // Create swarm from template
    const swarm = await this.swarmService.createSwarm(organizationId, userId, {
      name: `${item.name} - ${new Date().toISOString()}`,
      description: item.description,
      swarmType: SwarmType.MESH,
      objectives: {
        primary: `Operate ${item.name} marketplace template`,
        successCriteria: {},
      },
      topology: item.configuration?.topology || undefined,
      configuration: {
        ...item.configuration,
      },
      agents: item.configuration?.agents,
      tasks: item.configuration?.tasks,
      globalContext: {
        ...(item.metadata as Record<string, any>),
        marketplaceItemId: item.id,
        ...customizations,
      },
    });

    // Install agents from marketplace
    if (item.configuration?.agents) {
      for (const agentConfig of item.configuration.agents) {
        if (agentConfig.marketplaceItemId) {
          await this.marketplaceService.installItem(
            agentConfig.marketplaceItemId,
            { configuration: agentConfig.configuration },
            organizationId,
            userId,
          );
        }
      }
    }

    // Execute the swarm so the created template becomes operational
    await this.swarmService.executeSwarm(organizationId, swarm.id, userId, {});

    this.eventEmitter.emit('cross_module.swarm_created_from_marketplace', {
      swarmId: swarm.id,
      marketplaceItemId: item.id,
      organizationId,
      userId,
    });

    return swarm;
  }

  /**
   * Publish swarm as marketplace template
   */
  async publishSwarmToMarketplace(
    swarmId: string,
    organizationId: string,
    userId: string,
    listing: {
      name: string;
      description: string;
      price?: number;
      licenseType?: string;
    },
  ) {
    const swarm = await this.swarmService.getSwarm(organizationId, swarmId);

    if (swarm.organizationId !== organizationId) {
      throw new Error('Not authorized');
    }

    // Create marketplace item
    const item = await this.marketplaceService.createItem({
      name: listing.name,
      description: listing.description,
      type: MarketplaceItemType.AGENT_TEMPLATE,
      category: 'swarms',
      configuration: {
        topology: swarm.topology,
        topologyConfig: swarm.topology,
        coordinationConfig: swarm.configuration,
        consensusConfig: swarm.configuration?.consensusThreshold,
        resourceLimits: swarm.configuration?.resourceLimits,
        maxAgents: swarm.configuration?.maxAgents,
        agents: swarm.agents.map(a => ({
          agentId: a.id,
          name: a.name,
          role: a.role,
          capabilities: a.capabilities,
          configuration: a.reasoningConfiguration || a.llmConfiguration,
          resources: a.llmConfiguration,
        })),
      },
      price: listing.price || 0,
      licenseType: (listing.licenseType as LicenseType) || LicenseType.FREE,
      metadata: {
        swarmId: swarm.id,
        metrics: await this.swarmService.getSwarmAnalytics(organizationId, swarmId),
      },
    }, organizationId, userId);

    // Submit for review
    await this.marketplaceService.submitForReview(item.id, organizationId, userId);

    this.eventEmitter.emit('cross_module.swarm_published_to_marketplace', {
      swarmId,
      marketplaceItemId: item.id,
      organizationId,
      userId,
    });

    return item;
  }

  // ==================== QUANTUM-SWARM INTEGRATION ====================

  /**
   * Use quantum optimization for swarm task allocation
   */
  async optimizeSwarmTaskAllocation(
    swarmId: string,
    organizationId: string,
    problemData: {
      tasks: Array<{ id: string; requirements: Record<string, number>; priority: number; duration: number }>;
      agents: Array<{ id: string; capabilities: Record<string, number>; capacity: number }>;
    },
  ) {
    // Create quantum optimization job
    const job = await this.quantumService.createJob({
      name: `Swarm Task Allocation - ${swarmId}`,
      problemType: OptimizationProblemType.RESOURCE_ALLOCATION,
      problemData: {
        type: 'task_allocation',
        graph: {
          nodes: problemData.agents.length,
          edges: this.createTaskAllocationEdges(problemData),
        },
      },
      algorithm: OptimizationAlgorithm.QAOA,
      backendType: QuantumBackendType.SIMULATOR,
      numQubits: problemData.agents.length * 2,
      maxIterations: 100,
      shots: 1000,
    }, organizationId, 'system');

    // Run optimization
    await this.quantumService.runJob(job.id, organizationId, 'system');

    // Get results
    const result = await this.quantumService.getJobWithRelations(job.id, organizationId);

    // Apply allocation to swarm
    if (result.bestSolution) {
      await this.applyQuantumAllocation(swarmId, result.bestSolution, problemData, organizationId);
    }

    this.eventEmitter.emit('cross_module.quantum_swarm_optimization', {
      swarmId,
      jobId: job.id,
      organizationId,
      resultQuality: result.resultQuality,
    });

    return result;
  }

  private createTaskAllocationEdges(problemData: any): Array<[number, number, number]> {
    const edges: Array<[number, number, number]> = [];
    const { tasks, agents } = problemData;

    // Create edges between compatible agent-task pairs
    for (let i = 0; i < agents.length; i++) {
      for (let j = 0; j < tasks.length; j++) {
        const agent = agents[i];
        const task = tasks[j];

        // Check if agent can handle task
        let compatible = true;
        for (const [req, level] of Object.entries(task.requirements as Record<string, number>)) {
          if ((agent.capabilities[req] || 0) < Number(level)) {
            compatible = false;
            break;
          }
        }

        if (compatible) {
          // Weight based on priority and capability match
          let weight = task.priority;
          for (const [req, level] of Object.entries(task.requirements as Record<string, number>)) {
            weight += (agent.capabilities[req] || 0) - Number(level);
          }
          edges.push([i, agents.length + j, weight]);
        }
      }
    }

    return edges;
  }
  private async applyQuantumAllocation(
    swarmId: string,
    solution: any,
    problemData: any,
    organizationId: string,
  ): Promise<void> {
    const { tasks, agents } = problemData;
    const assignment = solution.assignment || [];

    // Task creation inside a swarm is performed by the swarm service's
    // execution pipeline; the quantum solution is recorded as swarm context
    // so the orchestrator can apply the allocation when it runs.
    for (let i = 0; i < tasks.length; i++) {
      if (assignment[i + agents.length] === 1) {
        // Find assigned agent
        let assignedAgent = null;
        for (let j = 0; j < agents.length; j++) {
          if (assignment[j] === 1 && this.canAgentHandleTask(agents[j], tasks[i])) {
            assignedAgent = agents[j];
            break;
          }
        }

        if (assignedAgent) {
          this.eventEmitter.emit('cross_module.quantum_task_allocated', {
            swarmId,
            organizationId,
            taskId: tasks[i].id,
            agentId: assignedAgent.id,
            quantumAllocated: true,
          });
        }
      }
    }
  }

  private canAgentHandleTask(agent: any, task: any): boolean {
    if (!task.requirements) return true;
    for (const [req, level] of Object.entries(task.requirements as Record<string, number>)) {
      if ((agent.capabilities[req] || 0) < Number(level)) return false;
    }
    return true;
  }

  // ==================== ANALYTICS INTEGRATION ====================

  /**
   * Create real-time analytics dashboard for marketplace
   */
  async createMarketplaceAnalyticsDashboard(
    organizationId: string,
    userId: string,
  ) {
    // Create data source for marketplace data
    const dataSource = await this.analyticsService.createDataSource({
      name: 'Marketplace Analytics',
      type: DataSourceType.POSTGRESQL,
      connectionConfig: {
        // Would use actual connection config
      },
    }, organizationId, userId);

    // Create dashboard
    const dashboard = await this.analyticsService.createDashboard({
      name: 'Marketplace Intelligence',
      type: DashboardType.OPERATIONAL,
      layout: {
        widgets: [
          { id: 'widget1', x: 0, y: 0, w: 6, h: 4 },
          { id: 'widget2', x: 6, y: 0, w: 6, h: 4 },
          { id: 'widget3', x: 0, y: 4, w: 12, h: 4 },
        ],
      },
    }, organizationId, userId);

    // Create widgets
    const widgets = [
      {
        title: 'Item Performance',
        type: WidgetType.LINE_CHART,
        queryConfig: {
          query: `SELECT date_trunc('day', created_at) as day, count(*) as items, sum(download_count) as downloads
                  FROM ai_agent_marketplace_items
                  WHERE organization_id = $1
                  GROUP BY day
                  ORDER BY day`,
        },
        dataSourceId: dataSource.id,
        position: { x: 0, y: 0, w: 6, h: 4 },
      },
      {
        title: 'Revenue by License Type',
        type: WidgetType.PIE_CHART,
        queryConfig: {
          query: `SELECT license_type, sum(amount) as revenue
                  FROM ai_agent_marketplace_purchases
                  WHERE organization_id = $1 AND status = 'completed'
                  GROUP BY license_type`,
        },
        dataSourceId: dataSource.id,
        position: { x: 6, y: 0, w: 6, h: 4 },
      },
      {
        title: 'Top Items by Installs',
        type: WidgetType.BAR_CHART,
        queryConfig: {
          query: `SELECT name, install_count
                  FROM ai_agent_marketplace_items
                  WHERE organization_id = $1
                  ORDER BY install_count DESC
                  LIMIT 10`,
        },
        dataSourceId: dataSource.id,
        position: { x: 0, y: 4, w: 12, h: 4 },
      },
    ];

    const createdWidgets = [];
    for (const widgetConfig of widgets) {
      createdWidgets.push(
        await this.analyticsService.createWidget(dashboard.id, widgetConfig, organizationId, userId),
      );
    }

    // Create alerts
    await this.analyticsService.createAlert({
      widgetId: createdWidgets[0]?.id,
      name: 'Low Download Alert',
      condition: { metric: 'downloads', operator: '<', threshold: 10 },
      severity: AlertSeverity.WARNING,
    }, organizationId, userId);

    return dashboard;
  }

  /**
   * Create swarm performance dashboard
   */
  async createSwarmAnalyticsDashboard(
    swarmId: string,
    organizationId: string,
    userId: string,
  ) {
    const swarm = await this.swarmService.getSwarm(organizationId, swarmId);

    const dashboard = await this.analyticsService.createDashboard({
      name: `Swarm Analytics: ${swarm.name}`,
      type: DashboardType.REAL_TIME,
    }, organizationId, userId);

    // Real-time widgets
    const widgets = [
      {
        title: 'Agent Status',
        type: WidgetType.GAUGE,
        queryConfig: {
          query: `SELECT status, count(*) as count
                  FROM ai_swarm_agents
                  WHERE swarm_id = $1
                  GROUP BY status`,
        },
        position: { x: 0, y: 0, w: 4, h: 4 },
      },
      {
        title: 'Task Throughput',
        type: WidgetType.LINE_CHART,
        queryConfig: {
          query: `SELECT date_trunc('minute', completed_at) as minute, count(*) as completed
                  FROM ai_swarm_tasks
                  WHERE swarm_id = $1 AND status = 'completed'
                  GROUP BY minute
                  ORDER BY minute`,
        },
        position: { x: 4, y: 0, w: 8, h: 4 },
      },
      {
        title: 'Consensus Rounds',
        type: WidgetType.BAR_CHART,
        queryConfig: {
          query: `SELECT status, count(*) as count
                  FROM ai_swarm_consensus
                  WHERE swarm_id = $1
                  GROUP BY status`,
        },
        position: { x: 0, y: 4, w: 6, h: 4 },
      },
      {
        title: 'Message Rate',
        type: WidgetType.LINE_CHART,
        queryConfig: {
          query: `SELECT date_trunc('second', created_at) as second, count(*) as messages
                  FROM ai_swarm_messages
                  WHERE swarm_id = $1
                  GROUP BY second
                  ORDER BY second
                  LIMIT 100`,
        },
        position: { x: 6, y: 4, w: 6, h: 4 },
      },
    ];

    for (const widgetConfig of widgets) {
      await this.analyticsService.createWidget(dashboard.id, widgetConfig, organizationId, userId);
    }

    return dashboard;
  }

  /**
   * Create quantum optimization dashboard
   */
  async createQuantumAnalyticsDashboard(
    organizationId: string,
    userId: string,
  ) {
    const dashboard = await this.analyticsService.createDashboard({
      name: 'Quantum Optimization Analytics',
      type: DashboardType.STRATEGIC,
    }, organizationId, userId);

    const widgets = [
      {
        title: 'Quantum vs Classical Performance',
        type: WidgetType.BAR_CHART,
        queryConfig: {
          query: `SELECT j.algorithm, j.result_quality, AVG(j.best_objective_value) as avg_value,
                         AVG(j.execution_time_seconds) as avg_time
                  FROM quantum_optimization_jobs j
                  WHERE j.organization_id = $1 AND j.status = 'completed'
                  GROUP BY j.algorithm, j.result_quality`,
        },
        position: { x: 0, y: 0, w: 8, h: 4 },
      },
      {
        title: 'Quantum Advantage',
        type: WidgetType.SCATTER_PLOT,
        queryConfig: {
          query: `SELECT c.classical_algorithm, c.classical_objective_value, c.quantum_advantage,
                         j.problem_type, j.algorithm
                  FROM quantum_optimization_comparisons c
                  JOIN quantum_optimization_jobs j ON c.job_id = j.id
                  WHERE j.organization_id = $1`,
        },
        position: { x: 8, y: 0, w: 4, h: 4 },
      },
      {
        title: 'Backend Utilization',
        type: WidgetType.PIE_CHART,
        queryConfig: {
          query: `SELECT backend_type, count(*) as jobs
                  FROM quantum_optimization_jobs
                  WHERE organization_id = $1
                  GROUP BY backend_type`,
        },
        position: { x: 0, y: 4, w: 6, h: 4 },
      },
      {
        title: 'Cost Analysis',
        type: WidgetType.AREA_CHART,
        queryConfig: {
          query: `SELECT date_trunc('day', created_at) as day, sum(cost_usd) as cost
                  FROM quantum_optimization_jobs
                  WHERE organization_id = $1 AND cost_usd > 0
                  GROUP BY day
                  ORDER BY day`,
        },
        position: { x: 6, y: 4, w: 6, h: 4 },
      },
    ];

    for (const widgetConfig of widgets) {
      await this.analyticsService.createWidget(dashboard.id, widgetConfig, organizationId, userId);
    }

    return dashboard;
  }

  // ==================== UNIFIED INTELLIGENCE ====================

  /**
   * Get unified ecosystem health
   */
  async getEcosystemHealth(organizationId: string): Promise<{
    marketplace: any;
    swarms: any;
    analytics: any;
    quantum: any;
    overall: 'healthy' | 'degraded' | 'critical';
  }> {
    const [marketplaceStats, swarms, analytics, quantum] = await Promise.all([
      this.marketplaceService.getMarketplaceStats(organizationId),
      this.getSwarmsHealth(organizationId),
      this.getAnalyticsHealth(organizationId),
      this.getQuantumHealth(organizationId),
    ]);

    const healthScores = [
      marketplaceStats.publishedItems > 0 ? 1 : 0,
      swarms.healthy / Math.max(swarms.total, 1),
      analytics.activeDashboards > 0 ? 1 : 0,
      quantum.completedJobs > 0 ? 1 : 0,
    ];

    const avgHealth = healthScores.reduce((a, b) => a + b, 0) / healthScores.length;
    let overall: 'healthy' | 'degraded' | 'critical' = 'healthy';
    if (avgHealth < 0.5) overall = 'critical';
    else if (avgHealth < 0.8) overall = 'degraded';

    return {
      marketplace: marketplaceStats,
      swarms,
      analytics,
      quantum,
      overall,
    };
  }

  private async getSwarmsHealth(organizationId: string): Promise<any> {
    const swarms = await this.swarmService.listSwarms(organizationId, { limit: 100 });
    const healthy = swarms.data.filter(s => s.status === SwarmStatus.COMPLETED || s.status === SwarmStatus.ACTIVE).length;
    return { total: swarms.total, healthy, active: swarms.data.filter(s => s.status === SwarmStatus.ACTIVE).length };
  }

  private async getAnalyticsHealth(organizationId: string): Promise<any> {
    const dashboards = await this.analyticsService.getDashboards({ limit: 100 }, organizationId);
    return { total: dashboards.total, activeDashboards: dashboards.data.filter(d => d.widgets?.length > 0).length };
  }

  private async getQuantumHealth(organizationId: string): Promise<any> {
    const jobs = await this.quantumService.getJobs({ limit: 100 }, organizationId);
    return {
      total: jobs.total,
      completedJobs: jobs.data.filter(j => j.status === JobStatus.COMPLETED).length,
      runningJobs: jobs.data.filter(j => j.status === JobStatus.RUNNING).length,
    };
  }

  /**
   * Generate cross-module recommendations
   */
  async generateRecommendations(organizationId: string): Promise<Array<{
    type: string;
    title: string;
    description: string;
    priority: 'high' | 'medium' | 'low';
    actions: string[];
  }>> {
    const recommendations = [];

    // Marketplace recommendations
    const marketplaceStats = await this.marketplaceService.getMarketplaceStats(organizationId);
    if (marketplaceStats.publishedItems === 0) {
      recommendations.push({
        type: 'marketplace',
        title: 'Publish Marketplace Items',
        description: 'No published items in marketplace. Publish templates to enable sharing and monetization.',
        priority: 'high' as const,
        actions: ['Create agent templates', 'Create swarm templates', 'Submit for review'],
      });
    }

    // Swarm recommendations
    const swarms = await this.swarmService.listSwarms(organizationId);
    if (swarms.data.length === 0) {
      recommendations.push({
        type: 'swarm',
        title: 'Create Agent Swarms',
        description: 'No active swarms. Create swarms for distributed task processing.',
        priority: 'medium' as const,
        actions: ['Design swarm topology', 'Add agents', 'Define tasks'],
      });
    }

    // Quantum recommendations
    const quantumJobs = await this.quantumService.getJobs({}, organizationId);
    if (quantumJobs.data.length === 0) {
      recommendations.push({
        type: 'quantum',
        title: 'Explore Quantum Optimization',
        description: 'No quantum optimization jobs. Consider quantum for complex optimization problems.',
        priority: 'low' as const,
        actions: ['Identify optimization problems', 'Create quantum jobs', 'Run benchmarks'],
      });
    } else if (quantumJobs.data.some(j => j.backendType === QuantumBackendType.SIMULATOR)) {
      recommendations.push({
        type: 'quantum',
        title: 'Upgrade to Quantum Hardware',
        description: 'Running on simulator only. Consider real quantum backends for production.',
        priority: 'medium' as const,
        actions: ['Configure IBM Quantum', 'Configure AWS Braket', 'Run hardware benchmarks'],
      });
    }

    // Analytics recommendations
    const dashboards = await this.analyticsService.getDashboards({}, organizationId);
    if (dashboards.total === 0) {
      recommendations.push({
        type: 'analytics',
        title: 'Create Analytics Dashboards',
        description: 'No dashboards created. Build real-time monitoring for your ecosystem.',
        priority: 'high' as const,
        actions: ['Create marketplace dashboard', 'Create swarm dashboard', 'Create quantum dashboard'],
      });
    }

    return recommendations;
  }

  // ==================== SCHEDULED SYNC ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async syncCrossModuleMetrics(): Promise<void> {
    this.logger.debug('Syncing cross-module metrics...');

    // This would aggregate metrics from all modules
    // and update unified dashboards

    this.eventEmitter.emit('cross_module.metrics_synced', {
      timestamp: new Date(),
    });
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkCrossModuleAlerts(): Promise<void> {
    // Check for cross-module issues
    // e.g., swarm using deprecated marketplace item
    // quantum job exceeding budget
    // analytics dashboard with stale data

    this.logger.debug('Checking cross-module alerts...');
  }
}
