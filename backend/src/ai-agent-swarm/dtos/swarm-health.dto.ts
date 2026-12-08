import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  ValidateNested,
  IsUUID,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  IsEnum,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';

export class HealthCheckRequestDto {
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  agentIds?: string[];

  @IsOptional()
  @IsString()
  swarmId?: string;

  @IsOptional()
  @IsBoolean()
  includeDetails?: boolean = false;

  @IsOptional()
  @IsObject()
  checks?: HealthCheckConfig;
}

export class HealthCheckConfig {
  cpu?: {
    threshold: number;
    checkIntervalMs?: number;
  };
  memory?: {
    threshold: number;
    checkIntervalMs?: number;
  };
  network?: {
    threshold: number;
    checkIntervalMs?: number;
  };
  disk?: {
    threshold: number;
    checkIntervalMs?: number;
  };
}

export class SwarmHealthResponseDto {
  overallScore: number;
  overallStatus: 'healthy' | 'degraded' | 'critical';
  swarmId: string;
  activeAgents: number;
  totalAgents: number;
  idleAgents: number;
  busyAgents: number;
  failedAgents: number;
  agentUtilization: number;
  taskSuccessRate: number;
  pendingTasks: number;
  runningTasks: number;
  failedTasks: number;
  averageLatencyMs: number;
  throughputPerMinute: number;
  resourceUtilization: {
    cpu: number;
    memory: number;
    network: number;
    disk: number;
  };
  topPerformers: Array<{
    agentId: string;
    score: number;
    tasksCompleted: number;
    successRate: number;
  }>;
  underperformers: Array<{
    agentId: string;
    score: number;
    issues: string[];
  }>;
  recommendations: string[];
  lastCheck: Date;
  checkedAt: Date;
}

export class AgentHealthDto {
  agentId: string;
  status: 'healthy' | 'degraded' | 'critical' | 'offline';
  score: number;
  currentLoad: number;
  maxCapacity: number;
  utilization: number;
  tasksCompleted: number;
  tasksRunning: number;
  averageLatencyMs: number;
  lastHeartbeat: Date;
  capabilities: string[];
  lastTask?: {
    taskId: string;
    startedAt: Date;
    durationMs: number;
    success: boolean;
  };
  issues: string[];
}

export class HealthComparisonDto {
  @IsString()
  swarmId: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HealthCheckRequestDto)
  compareSwarmIds?: HealthCheckRequestDto[];

  @IsOptional()
  @IsIn(['daily', 'weekly', 'monthly', 'custom'])
  period?: 'daily' | 'weekly' | 'monthly' | 'custom';
}

export class HealthReportDto {
  swarmId: string;
  reportPeriod: {
    from: Date;
    to: Date;
  };
  overallHealth: {
    score: number;
    status: 'healthy' | 'degraded' | 'critical';
    trend: 'improving' | 'declining' | 'stable';
  };
  agentHealthHistory: Array<{
    timestamp: Date;
    agentId: string;
    status: 'healthy' | 'degraded' | 'critical' | 'offline';
    score: number;
  }>;
  taskPerformanceHistory: Array<{
    timestamp: Date;
    successRate: number;
    averageLatency: number;
    throughput: number;
  }>;
  alerts: Array<{
    timestamp: Date;
    severity: 'low' | 'medium' | 'high' | 'critical';
    type: string;
    message: string;
    resolved: boolean;
    resolvedAt?: Date;
  }>;
  recommendations: Array<{
    priority: 'high' | 'medium' | 'low';
    action: string;
    impact: string;
    estimatedEffort: string;
  }>;
}