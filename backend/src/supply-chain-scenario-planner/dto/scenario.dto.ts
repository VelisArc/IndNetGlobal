import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsArray,
  IsNumber,
  IsBoolean,
  ValidateNested,
  Min,
  Max,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  ScenarioType,
  ScenarioStatus,
  ScenarioSeverity,
  TimeHorizon,
} from '../entities/scenario.entity';

// ============================================================
// Scenario DTOs
// ============================================================

export class CreateScenarioDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ScenarioType })
  @IsEnum(ScenarioType)
  scenarioType: ScenarioType;

  @ApiProperty({ enum: ScenarioSeverity })
  @IsEnum(ScenarioSeverity)
  severity: ScenarioSeverity;

  @ApiProperty({ enum: TimeHorizon })
  @IsEnum(TimeHorizon)
  timeHorizon: TimeHorizon;

  @ApiProperty()
  @IsObject()
  assumptions: Record<string, any>;

  @ApiProperty()
  @IsObject()
  parameters: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  initialConditions?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  shockDefinition?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  supplyChainMap?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;
}

export class UpdateScenarioDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ScenarioType })
  @IsOptional()
  @IsEnum(ScenarioType)
  scenarioType?: ScenarioType;

  @ApiPropertyOptional({ enum: ScenarioSeverity })
  @IsOptional()
  @IsEnum(ScenarioSeverity)
  severity?: ScenarioSeverity;

  @ApiPropertyOptional({ enum: TimeHorizon })
  @IsOptional()
  @IsEnum(TimeHorizon)
  timeHorizon?: TimeHorizon;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  assumptions?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  initialConditions?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  shockDefinition?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  supplyChainMap?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  mitigationStrategies?: Array<{
    strategyId: string;
    name: string;
    description: string;
    category: string;
    priority: string;
    estimatedCost: number;
    estimatedTimeToImplement: number;
    effectiveness: number;
    riskReduction: number;
    dependencies: string[];
    kpis: string[];
    owner: string;
    status: string;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ScenarioFiltersDto {
  @ApiPropertyOptional({ enum: ScenarioType })
  @IsOptional()
  @IsEnum(ScenarioType)
  scenarioType?: ScenarioType;

  @ApiPropertyOptional({ enum: ScenarioStatus })
  @IsOptional()
  @IsEnum(ScenarioStatus)
  status?: ScenarioStatus;

  @ApiPropertyOptional({ enum: ScenarioSeverity })
  @IsOptional()
  @IsEnum(ScenarioSeverity)
  severity?: ScenarioSeverity;

  @ApiPropertyOptional({ enum: TimeHorizon })
  @IsOptional()
  @IsEnum(TimeHorizon)
  timeHorizon?: TimeHorizon;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number;
}

export class RunScenarioDto {
  @ApiPropertyOptional({ enum: ['full', 'quick', 'monte_carlo', 'sensitivity', 'stress_test'] })
  @IsOptional()
  @IsEnum(['full', 'quick', 'monte_carlo', 'sensitivity', 'stress_test'])
  runType?: 'full' | 'quick' | 'monte_carlo' | 'sensitivity' | 'stress_test';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputParameters?: Record<string, any>;
}

export class CreateTemplateDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ScenarioType })
  @IsEnum(ScenarioType)
  scenarioType: ScenarioType;

  @ApiProperty({ enum: TimeHorizon })
  @IsEnum(TimeHorizon)
  defaultTimeHorizon: TimeHorizon;

  @ApiProperty({ enum: ScenarioSeverity })
  @IsEnum(ScenarioSeverity)
  defaultSeverity: ScenarioSeverity;

  @ApiProperty()
  @IsObject()
  defaultAssumptions: Record<string, any>;

  @ApiProperty()
  @IsObject()
  defaultParameters: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  defaultShockDefinition?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  suggestedMitigations?: Array<{
    name: string;
    description: string;
    category: string;
    priority: string;
    estimatedCost: number;
    estimatedTimeToImplement: number;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  defaultTags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class CreateWhatIfAnalysisDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  scenarioId?: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariableChangeDto)
  variableChanges: VariableChangeDto[];
}

export class VariableChangeDto {
  @ApiProperty()
  @IsString()
  variablePath: string;

  @ApiProperty()
  originalValue: any;

  @ApiProperty()
  newValue: any;

  @ApiProperty({ enum: ['absolute', 'percentage', 'multiplier'] })
  @IsEnum(['absolute', 'percentage', 'multiplier'])
  changeType: 'absolute' | 'percentage' | 'multiplier';
}

export class CompareScenariosDto {
  @ApiProperty()
  @IsUUID()
  baseScenarioId: string;

  @ApiProperty()
  @IsUUID()
  comparisonScenarioId: string;
}

export class MitigationStrategyDto {
  @ApiProperty()
  @IsString()
  strategyId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: ['sourcing', 'inventory', 'logistics', 'production', 'financial', 'collaboration'] })
  @IsEnum(['sourcing', 'inventory', 'logistics', 'production', 'financial', 'collaboration'])
  category: string;

  @ApiProperty({ enum: ['low', 'medium', 'high', 'critical'] })
  @IsEnum(['low', 'medium', 'high', 'critical'])
  priority: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  estimatedCost: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  estimatedTimeToImplement: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  effectiveness: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  riskReduction: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  kpis?: string[];

  @ApiProperty()
  @IsString()
  owner: string;
}

export class ScenarioResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: ScenarioType })
  scenarioType: ScenarioType;

  @ApiProperty({ enum: ScenarioStatus })
  status: ScenarioStatus;

  @ApiProperty({ enum: ScenarioSeverity })
  severity: ScenarioSeverity;

  @ApiProperty({ enum: TimeHorizon })
  timeHorizon: TimeHorizon;

  @ApiProperty()
  assumptions: Record<string, any>;

  @ApiProperty()
  parameters: Record<string, any>;

  @ApiPropertyOptional()
  results?: Record<string, any>;

  @ApiPropertyOptional()
  impactAnalysis?: Record<string, any>;

  @ApiPropertyOptional()
  mitigationStrategies?: any[];

  @ApiPropertyOptional()
  kpiImpacts?: Record<string, any>;

  @ApiProperty()
  isTemplate: boolean;

  @ApiProperty()
  runCount: number;

  @ApiPropertyOptional()
  lastRunAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ScenarioRunResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  runId: string;

  @ApiProperty({ enum: ['full', 'quick', 'monte_carlo', 'sensitivity', 'stress_test'] })
  runType: string;

  @ApiProperty({ enum: ['pending', 'running', 'completed', 'failed', 'cancelled'] })
  status: string;

  @ApiPropertyOptional()
  results?: Record<string, any>;

  @ApiPropertyOptional()
  kpiResults?: Record<string, any>;

  @ApiPropertyOptional()
  executionLog?: Array<{
    timestamp: Date;
    step: string;
    status: string;
    message: string;
    durationMs?: number;
  }>;

  @ApiPropertyOptional()
  errorMessage?: string;

  @ApiPropertyOptional()
  durationMs?: number;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional()
  completedAt?: Date;
}

export class WhatIfAnalysisResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  variableChanges: VariableChangeDto[];

  @ApiPropertyOptional()
  baselineResults?: Record<string, any>;

  @ApiPropertyOptional()
  projectedResults?: Record<string, any>;

  @ApiPropertyOptional()
  deltaAnalysis?: Record<string, any>;

  @ApiPropertyOptional()
  sensitivityScores?: Record<string, number>;

  @ApiProperty({ enum: ['pending', 'running', 'completed', 'failed'] })
  status: string;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional()
  completedAt?: Date;
}

export class TemplateResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: ScenarioType })
  scenarioType: ScenarioType;

  @ApiProperty({ enum: TimeHorizon })
  defaultTimeHorizon: TimeHorizon;

  @ApiProperty({ enum: ScenarioSeverity })
  defaultSeverity: ScenarioSeverity;

  @ApiProperty()
  defaultAssumptions: Record<string, any>;

  @ApiProperty()
  defaultParameters: Record<string, any>;

  @ApiProperty()
  isPublic: boolean;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  usageCount: number;

  @ApiProperty()
  createdAt: Date;
}