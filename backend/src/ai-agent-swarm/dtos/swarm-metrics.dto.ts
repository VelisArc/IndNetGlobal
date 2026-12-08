import {
  IsString,
  IsOptional,
  IsNumber,
  Min,
  Max,
  IsEnum,
  IsIn,
  IsUUID,
  IsArray,
  ValidateNested,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';

export class MetricsQueryDto {
  @IsOptional()
  @IsUUID()
  swarmId?: string;

  @IsOptional()
  @IsIn(['cpu_utilization', 'memory_utilization', 'task_latency', 'throughput', 'error_rate', 'cost', 'token_usage'])
  metricType?: string;

  @IsOptional()
  @IsIn(['realtime', 'hourly', 'daily', 'weekly', 'monthly'])
  granularity?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  from?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  to?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number = 100;
}

export class MetricsResponseDto {
  timestamp: Date;
  swarmId: string;
  metrics: {
    cpuUtilization: number;
    memoryUtilization: number;
    diskUtilization: number;
    networkUtilization: number;
    activeAgents: number;
    idleAgents: number;
    busyAgents: number;
    tasksCompleted: number;
    tasksRunning: number;
    tasksFailed: number;
    averageLatencyMs: number;
    throughput: number;
    errorRate: number;
    totalTokensUsed: number;
    totalCostUsd: number;
    avgTaskDurationMs: number;
    avgAgentUtilization: number;
  };
  alerts?: Array<{
    timestamp: Date;
    severity: 'low' | 'medium' | 'high' | 'critical';
    metric: string;
    currentValue: number;
    threshold: number;
  }>;
}

export class ComparativeMetricsDto {
  currentPeriod: {
    from: Date;
    to: Date;
    metrics: MetricsResponseDto['metrics'];
  };
  previousPeriod: {
    from: Date;
    to: Date;
    metrics: MetricsResponseDto['metrics'];
  };
  comparison: {
    cpuChange: number;
    memoryChange: number;
    throughputChange: number;
    latencyChange: number;
    costChange: number;
    efficiencyChange: number;
  };
}

export class MetricsAlertDto {
  @IsIn(['cpu', 'memory', 'disk', 'network', 'latency', 'throughput', 'error_rate', 'cost'])
  metricType: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  threshold: number;

  @IsString()
  condition: 'above' | 'below';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  agentIds?: string[];

  @IsOptional()
  @IsString()
  message?: string;
}

export class MetricsHistoryDto {
  metricType: string;
  points: Array<{
    timestamp: Date;
    value: number;
    agentId?: string;
    swarmId: string;
  }>;
  trend: Array<{
    direction: 'up' | 'down' | 'stable';
    rate: number; // per hour
    confidence: number; // 0-1
  }>;
  forecast?: Array<{
    timestamp: Date;
    predictedValue: number;
    confidenceInterval: [number, number];
  }>;
}