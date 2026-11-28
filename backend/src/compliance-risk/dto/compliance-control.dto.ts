import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsArray,
  IsBoolean,
  IsNumber,
  IsUUID,
  IsDate,
  Min,
  Max,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ControlType,
  ControlFrequency,
  ControlStatus,
  ControlAutomation,
} from '../entities/compliance-control.entity';

export class ControlDesignDto {
  @ApiProperty()
  @IsString()
  objective: string;

  @ApiProperty()
  @IsString()
  procedure: string;

  @ApiProperty()
  @IsString()
  responsibleRole: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  segregationOfDuties?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  evidenceRetention?: string;
}

export class ControlImplementationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  systems?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tools?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  processes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dataSources?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  deployedAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;
}

export class ControlTestingDto {
  @ApiProperty({ enum: ['inquiry', 'observation', 'inspection', 'reperformance', 'analytical', 'automated'] })
  @IsIn(['inquiry', 'observation', 'inspection', 'reperformance', 'analytical', 'automated'])
  approach: 'inquiry' | 'observation' | 'inspection' | 'reperformance' | 'analytical' | 'automated';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  sampleSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  samplingMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  testProcedure?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expectedResults?: string;

  @ApiPropertyOptional({ enum: ControlFrequency })
  @IsOptional()
  @IsEnum(ControlFrequency)
  frequency?: ControlFrequency;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  lastTestedAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  nextTestDueAt?: Date;
}

export class ControlMetricDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsNumber()
  target: number;

  @ApiProperty()
  @IsString()
  unit: string;

  @ApiProperty({ enum: ControlFrequency })
  @IsEnum(ControlFrequency)
  frequency: ControlFrequency;
}

export class ControlKriDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsNumber()
  threshold: number;

  @ApiProperty()
  @IsString()
  unit: string;
}

export class ControlMetricsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ControlMetricDto)
  keyPerformanceIndicators?: ControlMetricDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ControlKriDto)
  keyRiskIndicators?: ControlKriDto[];
}

export class CreateControlDto {
  @ApiProperty()
  @IsString()
  controlId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ControlType })
  @IsEnum(ControlType)
  type: ControlType;

  @ApiProperty({ enum: ControlFrequency })
  @IsEnum(ControlFrequency)
  frequency: ControlFrequency;

  @ApiPropertyOptional({ enum: ControlStatus })
  @IsOptional()
  @IsEnum(ControlStatus)
  status?: ControlStatus;

  @ApiPropertyOptional({ enum: ControlAutomation })
  @IsOptional()
  @IsEnum(ControlAutomation)
  automation?: ControlAutomation;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ControlDesignDto)
  design: ControlDesignDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlImplementationDto)
  implementation?: ControlImplementationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlTestingDto)
  testing?: ControlTestingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlMetricsDto)
  metrics?: ControlMetricsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    category?: string;
    frameworkReferences?: string[];
    relatedControls?: string[];
    customFields?: Record<string, any>;
  };

  @ApiProperty()
  @IsUUID()
  requirementId: string;

  @ApiProperty()
  @IsUUID()
  ownerId: string;
}

export class UpdateControlDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ControlType })
  @IsOptional()
  @IsEnum(ControlType)
  type?: ControlType;

  @ApiPropertyOptional({ enum: ControlFrequency })
  @IsOptional()
  @IsEnum(ControlFrequency)
  frequency?: ControlFrequency;

  @ApiPropertyOptional({ enum: ControlStatus })
  @IsOptional()
  @IsEnum(ControlStatus)
  status?: ControlStatus;

  @ApiPropertyOptional({ enum: ControlAutomation })
  @IsOptional()
  @IsEnum(ControlAutomation)
  automation?: ControlAutomation;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlDesignDto)
  design?: ControlDesignDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlImplementationDto)
  implementation?: ControlImplementationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlTestingDto)
  testing?: ControlTestingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ControlMetricsDto)
  metrics?: ControlMetricsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    category?: string;
    frameworkReferences?: string[];
    relatedControls?: string[];
    customFields?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class ControlQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ControlType })
  @IsOptional()
  @IsEnum(ControlType)
  type?: ControlType;

  @ApiPropertyOptional({ enum: ControlStatus })
  @IsOptional()
  @IsEnum(ControlStatus)
  status?: ControlStatus;

  @ApiPropertyOptional({ enum: ControlAutomation })
  @IsOptional()
  @IsEnum(ControlAutomation)
  automation?: ControlAutomation;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  requirementId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}
