import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Agent, AgentStatus, AgentCapability } from './entities/agent.entity';
import { AgentTool, ToolCategory, ToolStatus } from './entities/agent-tool.entity';

export interface RegisteredAgent {
  id: string;
  name: string;
  type: string;
  status: AgentStatus;
  capabilities: AgentCapability[];
  endpoint?: string;
  metadata: Record<string, any>;
  registeredAt: Date;
  lastHeartbeat: Date;
  health: AgentHealth;
}

export interface AgentHealth {
  status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  lastCheck: Date;
  metrics: HealthMetrics;
  issues: HealthIssue[];
}

export interface HealthMetrics {
  cpuPercent: number;
  memoryPercent: number;
  diskPercent: number;
  networkLatencyMs: number;
  errorRate: number;
  responseTimeMs: number;
  uptimeSeconds: number;
}

export interface HealthIssue {
  severity: 'info' | 'warning' | 'critical';
  message: string;
  component: string;
  timestamp: Date;
}

export interface AgentRegistration {
  agentId: string;
  name: string;
  type: string;
  capabilities: AgentCapability[];
  endpoint?: string;
  configuration: AgentConfiguration;
  metadata: Record<string, any>;
}

export interface AgentConfiguration {
  maxConcurrentExecutions: number;
  maxExecutionTimeMs: number;
  defaultTimeoutMs: number;
  retryPolicy: RetryPolicy;
  resourceLimits: ResourceLimits;
  security: SecurityConfig;
  monitoring: MonitoringConfig;
}

export interface RetryPolicy {
  maxRetries: number;
  backoffMs: number;
  maxBackoffMs: number;
  retryableErrors: string[];
}

export interface ResourceLimits {
  maxMemoryMB: number;
  maxCPUPercent: number;
  maxDiskMB: number;
  maxNetworkMbps: number;
  maxGPUMemoryMB: number;
}

export interface SecurityConfig {
  sandboxEnabled: boolean;
  allowedDomains: string[];
  blockedDomains: string[];
  allowedCommands: string[];
  blockedCommands: string[];
  networkPolicy: 'none' | 'internal' | 'external' | 'custom';
}

export interface MonitoringConfig {
  enabled: boolean;
  intervalSeconds: number;
  metrics: string[];
  alertThresholds: AlertThreshold[];
}

export interface AlertThreshold {
  metric: string;
  warning: number;
  critical: number;
}

@Injectable()
export class AgentRegistryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AgentRegistryService.name);
  private registeredAgents: Map<string, RegisteredAgent> = new Map();
  private agentCapabilities: Map<string, AgentCapability[]> = new Map();
  private agentEndpoints: Map<string, string> = new Map();
  private healthCheckInterval: NodeJS.Timeout;
  private deregistrationCallbacks: Map<string, () => Promise<void>> = new Map();

  constructor(
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<Agent>,
    @InjectRepository(AgentTool)
    private readonly toolRepository: Repository<AgentTool>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.loadRegisteredAgents();
    this.startHealthChecks();
    this.logger.log('Agent Registry Service initialized');
  }

  async onModuleDestroy() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    // Deregister all agents
    for (const agentId of this.registeredAgents.keys()) {
      await this.registerAgent(agentId);
    }
    this.logger.log('Agent Registry Service stopped');
  }

  private async loadRegisteredAgents() {
    const agents = await this.agentRepository.find({
      where: { status: In([AgentStatus.ACTIVE, AgentStatus.INACTIVE]) },
    });

    for (const agent of agents) {
      this.registeredAgents.set(agent.id, {
        id: agent.id,
        name: agent.name,
        type: agent.type,
        status: agent.status,
        capabilities: agent.capabilities,
        metadata: agent.metadata || {},
        registeredAt: agent.createdAt,
        lastHeartbeat: agent.lastActiveAt || agent.updatedAt,
        health: {
          status: 'unknown',
          lastCheck: new Date(),
          metrics: {
            cpuPercent: 0,
            memoryPercent: 0,
            diskPercent: 0,
            networkLatencyMs: 0,
            errorRate: 0,
            responseTimeMs: 0,
            uptimeSeconds: 0,
          },
          issues: [],
        },
      });
      this.agentCapabilities.set(agent.id, agent.capabilities);
    }

    this.logger.log(`Loaded ${this.registeredAgents.size} registered agents`);
  }

  private startHealthChecks() {
    this.healthCheckInterval = setInterval(async () => {
      await this.performHealthChecks();
    }, 60000); // Every minute
  }

  async registerAgent(agent: any): Promise<void> {
    const registered: RegisteredAgent = {
      id: agent.id,
      name: agent.name,
      type: agent.type,
      status: agent.status,
      capabilities: agent.capabilities || [],
      endpoint: agent.endpoint,
      metadata: agent.metadata || {},
      registeredAt: new Date(),
      lastHeartbeat: new Date(),
      health: {
        status: 'unknown',
        lastCheck: new Date(),
        metrics: {
          cpuPercent: 0,
          memoryPercent: 0,
          diskPercent: 0,
          networkLatencyMs: 0,
          errorRate: 0,
          responseTimeMs: 0,
          uptimeSeconds: 0,
        },
        issues: [],
      },
    };

    this.registeredAgents.set(agent.id, registered);
    this.agentCapabilities.set(agent.id, agent.capabilities || []);

    if (agent.endpoint) {
      this.agentEndpoints.set(agent.id, agent.endpoint);
    }

    this.eventEmitter.emit('agent.registered', { agentId: agent.id });
    this.logger.log(`Registered agent: ${agent.name} (${agent.id})`);
  }

  async unregisterAgent(agentId: string): Promise<void> {
    const agent = this.registeredAgents.get(agentId);
    if (!agent) return;

    // Call deregistration callback if exists
    const callback = this.deregistrationCallbacks.get(agentId);
    if (callback) {
      try {
        await callback();
      } catch (error) {
        this.logger.error(`Deregistration callback failed for ${agentId}: ${error.message}`);
      }
    }

    this.registeredAgents.delete(agentId);
    this.agentCapabilities.delete(agentId);
    this.agentEndpoints.delete(agentId);
    this.deregistrationCallbacks.delete(agentId);

    this.eventEmitter.emit('agent.unregistered', { agentId });
    this.logger.log(`Unregistered agent: ${agentId}`);
  }

  registerDeregistrationCallback(agentId: string, callback: () => Promise<void>): void {
    this.deregistrationCallbacks.set(agentId, callback);
  }

  async updateAgentStatus(agentId: string, status: any): Promise<void> {
    const agent = this.registeredAgents.get(agentId);
    if (!agent) return;

    agent.status = status;
    agent.lastHeartbeat = new Date();
    this.registeredAgents.set(agentId, agent);

    this.eventEmitter.emit('agent.status_changed', { agentId, status });
  }

  async updateAgentCapabilities(agentId: string, capabilities: any[]): Promise<void> {
    this.agentCapabilities.set(agentId, capabilities);
    const agent = this.registeredAgents.get(agentId);
    if (agent) {
      agent.capabilities = capabilities;
      this.registeredAgents.set(agentId, agent);
    }
  }

  async updateAgentEndpoint(agentId: string, endpoint: string): Promise<void> {
    this.agentEndpoints.set(agentId, endpoint);
    const agent = this.registeredAgents.get(agentId);
    if (agent) {
      agent.endpoint = endpoint;
      this.registeredAgents.set(agentId, agent);
    }
  }

  async updateAgentMetadata(agentId: string, metadata: Record<string, any>): Promise<void> {
    const agent = this.registeredAgents.get(agentId);
    if (!agent) return;

    agent.metadata = { ...agent.metadata, ...metadata };
    this.registeredAgents.set(agentId, agent);
  }

  getAgent(agentId: string): RegisteredAgent | undefined {
    return this.registeredAgents.get(agentId);
  }

  getAgentCapabilities(agentId: string): any[] {
    return this.agentCapabilities.get(agentId) || [];
  }

  getAgentEndpoint(agentId: string): string | undefined {
    return this.agentEndpoints.get(agentId);
  }

  getAllAgents(): RegisteredAgent[] {
    return Array.from(this.registeredAgents.values());
  }

  getActiveAgents(): RegisteredAgent[] {
    return Array.from(this.registeredAgents.values()).filter(a => a.status === 'active');
  }

  getAgentsByCapability(capability: any): RegisteredAgent[] {
    return Array.from(this.registeredAgents.values()).filter(
      a => a.capabilities.includes(capability)
    );
  }

  getAgentsByType(type: string): RegisteredAgent[] {
    return Array.from(this.registeredAgents.values()).filter(a => a.type === type);
  }

  async findAgentsForTask(requiredCapabilities: any[], preferredType?: string): Promise<RegisteredAgent[]> {
    let candidates = Array.from(this.registeredAgents.values()).filter(
      a => a.status === 'active' && a.health.status === 'healthy'
    );

    // Filter by required capabilities
    candidates = candidates.filter(a =>
      requiredCapabilities.every(cap => a.capabilities.includes(cap))
    );

    // Filter by preferred type
    if (preferredType) {
      candidates = candidates.filter(a => a.type === preferredType);
    }

    // Sort by health and load
    candidates.sort((a, b) => {
      // Prefer healthier agents
      const healthOrder = { healthy: 0, degraded: 1, unhealthy: 2, unknown: 3 };
      const healthDiff = healthOrder[a.health.status] - healthOrder[b.health.status];
      if (healthDiff !== 0) return healthDiff;

      // Then by load (lower error rate first)
      return a.health.metrics.errorRate - b.health.metrics.errorRate;
    });

    return candidates;
  }

  async heartbeat(agentId: string, metrics?: any): Promise<void> {
    const agent = this.registeredAgents.get(agentId);
    if (!agent) return;

    agent.lastHeartbeat = new Date();

    if (metrics) {
      agent.health.metrics = { ...agent.health.metrics, ...metrics };
      agent.health.lastCheck = new Date();

      // Determine health status based on metrics
      agent.health.status = this.calculateHealthStatus(agent.health.metrics);
    }

    this.registeredAgents.set(agentId, agent);
  }

  private calculateHealthStatus(metrics: any): 'healthy' | 'degraded' | 'unhealthy' | 'unknown' {
    if (metrics.errorRate > 0.1) return 'unhealthy';
    if (metrics.errorRate > 0.05) return 'degraded';
    if (metrics.cpuPercent > 90) return 'degraded';
    if (metrics.memoryPercent > 90) return 'degraded';
    if (metrics.responseTimeMs > 5000) return 'degraded';
    return 'healthy';
  }

  async getAgentHealth(agentId: string): Promise<any> {
    const agent = this.registeredAgents.get(agentId);
    return agent?.health || { status: 'unknown', lastCheck: new Date() };
  }

  async performHealthChecks(): Promise<void> {
    for (const [agentId, agent] of this.registeredAgents) {
      if (agent.status !== 'active') continue;

      // Check if agent has sent heartbeat recently
      const timeSinceHeartbeat = Date.now() - agent.lastHeartbeat.getTime();
      if (timeSinceHeartbeat > 120000) { // 2 minutes
        // Agent might be unhealthy
        agent.health.status = 'unhealthy';
        agent.health.issues.push({
          severity: 'critical',
          message: 'No heartbeat received for 2 minutes',
          component: 'heartbeat',
          timestamp: new Date(),
        });
        this.registeredAgents.set(agentId, agent);
        this.eventEmitter.emit('agent.unhealthy', { agentId, reason: 'heartbeat_timeout' });
      }
    }
  }

  getAgentCount(): number {
    return this.registeredAgents.size;
  }

  getActiveAgentCount(): number {
    return Array.from(this.registeredAgents.values()).filter(a => a.status === 'active').length;
  }

  getAgentStats(): any {
    const agents = Array.from(this.registeredAgents.values());
    return {
      total: agents.length,
      active: agents.filter(a => a.status === 'active').length,
      inactive: agents.filter(a => a.status === 'inactive').length,
      healthy: agents.filter(a => a.health.status === 'healthy').length,
      degraded: agents.filter(a => a.health.status === 'degraded').length,
      unhealthy: agents.filter(a => a.health.status === 'unhealthy').length,
      byType: agents.reduce((acc, a) => {
        acc[a.type] = (acc[a.type] || 0) + 1;
        return acc;
      }, {}),
      byCapability: agents.reduce((acc, a) => {
        a.capabilities.forEach(cap => {
          acc[cap] = (acc[cap] || 0) + 1;
        });
        return acc;
      }, {}),
    };
  }

  async findBestAgentForTask(requirements: {
    capabilities: string[];
    type?: string;
    maxLatency?: number;
    minSuccessRate?: number;
  }): Promise<string | null> {
    let candidates = Array.from(this.registeredAgents.values()).filter(
      a => a.status === 'active' && a.health.status === 'healthy'
    );

    if (requirements.type) {
      candidates = candidates.filter(a => a.type === requirements.type);
    }

    candidates = candidates.filter(a =>
      requirements.capabilities.every(cap => a.capabilities.some(agentCapability => String(agentCapability) === cap)),
    );

    if (requirements.maxLatency) {
      candidates = candidates.filter(a => a.health.metrics.responseTimeMs <= requirements.maxLatency!);
    }

    if (requirements.minSuccessRate) {
      candidates = candidates.filter(a => (1 - a.health.metrics.errorRate) >= requirements.minSuccessRate!);
    }

    // Sort by health score and load
    candidates.sort((a, b) => {
      const healthScore = (1 - a.health.metrics.errorRate) * (1 - a.health.metrics.cpuPercent / 100);
      const otherHealthScore = (1 - b.health.metrics.errorRate) * (1 - b.health.metrics.cpuPercent / 100);
      return otherHealthScore - healthScore;
    });

    return candidates[0]?.id || null;
  }

  async getAgentLoad(agentId: string): Promise<{
    currentExecutions: number;
    queuedExecutions: number;
    avgLatency: number;
    errorRate: number;
  } | null> {
    const agent = this.registeredAgents.get(agentId);
    if (!agent) return null;

    // This would query actual execution data
    // For now, return mock data
    return {
      currentExecutions: 0,
      queuedExecutions: 0,
      avgLatency: agent.health.metrics.responseTimeMs,
      errorRate: agent.health.metrics.errorRate,
    };
  }
}
