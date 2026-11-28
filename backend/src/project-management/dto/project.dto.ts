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
  Min,
  Max,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ProjectType,
  ProjectStatus,
  ProjectPriority,
  ProjectMethodology,
} from '../entities/project.entity';

export class ProjectBudgetDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  total: number;

  @ApiProperty()
  @IsString()
  currency: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  spent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  remaining?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  breakdown?: Array<{
    category: string;
    planned: number;
    actual: number;
  }>;
}

export class ProjectTimelineDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  phases: Array<{
    id: string;
    name: string;
    startDate: Date;
    endDate: Date;
    status: 'pending' | 'active' | 'completed' | 'delayed';
    milestones: string[];
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  criticalPath?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  bufferDays?: number;
}

export class ProjectTeamDto {
  @ApiProperty()
  @IsUUID()
  projectManagerId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sponsorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  stakeholders?: Array<{
    userId: string;
    role: string;
    responsibility: string;
    allocationPercentage: number;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  members?: Array<{
    userId: string;
    role: string;
    allocationPercentage: number;
    startDate: Date;
    endDate?: Date;
  }>;
}

export class ProjectSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  workingDays?: number[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workingHoursStart?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workingHoursEnd?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsDate({ each: true })
  @Type(() => Date)
  holidays?: Date[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoCalculateProgress?: boolean;

  @ApiPropertyOptional({ enum: ['manual', 'task_based', 'milestone_based', 'effort_based'] })
  @IsOptional()
  @IsString()
  progressMethod?: string;
}

export class ProjectKpiDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  scheduleVariance?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  costVariance?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  schedulePerformanceIndex?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  costPerformanceIndex?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimateAtCompletion?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimateToComplete?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  varianceAtCompletion?: number;
}

export class ProjectHealthDto {
  @ApiPropertyOptional({ enum: ['green', 'yellow', 'red'] })
  @IsOptional()
  @IsString()
  overall?: string;

  @ApiPropertyOptional({ enum: ['green', 'yellow', 'red'] })
  @IsOptional()
  @IsString()
  schedule?: string;

  @ApiPropertyOptional({ enum: ['green', 'yellow', 'red'] })
  @IsOptional()
  @IsString()
  budget?: string;

  @ApiPropertyOptional({ enum: ['green', 'yellow', 'red'] })
  @IsOptional()
  @IsString()
  scope?: string;

  @ApiPropertyOptional({ enum: ['green', 'yellow', 'red'] })
  @IsOptional()
  @IsString()
  quality?: string;

  @ApiPropertyOptional({ enum: ['green', 'yellow', 'red'] })
  @IsOptional()
  @IsString()
  risks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  lastAssessedAt?: Date;
}

export class CreateProjectDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ProjectType })
  @IsEnum(ProjectType)
  type: ProjectType;

  @ApiPropertyOptional({ enum: ProjectStatus })
  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @ApiPropertyOptional({ enum: ProjectPriority })
  @IsOptional()
  @IsEnum(ProjectPriority)
  priority?: ProjectPriority;

  @ApiPropertyOptional({ enum: ProjectMethodology })
  @IsOptional()
  @IsEnum(ProjectMethodology)
  methodology?: ProjectMethodology;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectBudgetDto)
  budget?: ProjectBudgetDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectTimelineDto)
  timeline?: ProjectTimelineDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectTeamDto)
  team?: ProjectTeamDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectSettingsDto)
  settings?: ProjectSettingsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectKpiDto)
  kpis?: ProjectKpiDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectHealthDto)
  health?: ProjectHealthDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    category?: string;
    department?: string;
    costCenter?: string;
    clientId?: string;
    contractId?: string;
    parentProjectId?: string;
    relatedProjects?: string[];
    externalReference?: string;
    customFields?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sponsorId?: string;

  @ApiProperty()
  @IsUUID()
  projectManagerId: string;
}

export class UpdateProjectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ProjectType })
  @IsOptional()
  @IsEnum(ProjectType)
  type?: ProjectType;

  @ApiPropertyOptional({ enum: ProjectStatus })
  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @ApiPropertyOptional({ enum: ProjectPriority })
  @IsOptional()
  @IsEnum(ProjectPriority)
  priority?: ProjectPriority;

  @ApiPropertyOptional({ enum: ProjectMethodology })
  @IsOptional()
  @IsEnum(ProjectMethodology)
  methodology?: ProjectMethodology;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectBudgetDto)
  budget?: ProjectBudgetDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectTimelineDto)
  timeline?: ProjectTimelineDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectTeamDto)
  team?: ProjectTeamDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectSettingsDto)
  settings?: ProjectSettingsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectKpiDto)
  kpis?: ProjectKpiDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectHealthDto)
  health?: ProjectHealthDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: {
    tags?: string[];
    category?: string;
    department?: string;
    costCenter?: string;
    clientId?: string;
    contractId?: string;
    parentProjectId?: string;
    relatedProjects?: string[];
    externalReference?: string;
    customFields?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sponsorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectManagerId?: string;
}

export class ProjectQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ProjectType })
  @IsOptional()
  @IsEnum(ProjectType)
  type?: ProjectType;

  @ApiPropertyOptional({ enum: ProjectStatus })
  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @ApiPropertyOptional({ enum: ProjectPriority })
  @IsOptional()
  @IsEnum(ProjectPriority)
  priority?: ProjectPriority;

  @ApiPropertyOptional({ enum: ProjectMethodology })
  @IsOptional()
  @IsEnum(ProjectMethodology)
  methodology?: ProjectMethodology;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectManagerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sponsorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startDateFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startDateTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDateFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDateTo?: Date;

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

export class UpdateProjectStatusDto {
  @ApiProperty({ enum: ProjectStatus })
  @IsEnum(ProjectStatus)
  status: ProjectStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ProjectStatsDto {
  @ApiProperty()
  @IsNumber()
  totalProjects: number;

  @ApiProperty()
  @IsNumber()
  activeProjects: number;

  @ApiProperty()
  @IsNumber()
  completedProjects: number;

  @ApiProperty()
  @IsNumber()
  onHoldProjects: number;

  @ApiProperty()
  @IsNumber()
  overdueProjects: number;

  @ApiProperty()
  @IsNumber()
  totalBudget: number;

  @ApiProperty()
  @IsNumber()
  totalSpent: number;

  @ApiProperty()
  @IsNumber()
  avgCompletionRate: number;

  @ApiProperty()
  @IsObject()
  byType: Record<string, number>;

  @ApiProperty()
  @IsObject()
  byStatus: Record<string, number>;

  @ApiProperty()
  @IsObject()
  byMethodology: Record<string, number>;
}
