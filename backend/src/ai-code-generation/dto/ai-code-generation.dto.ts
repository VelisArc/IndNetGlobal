import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  Length,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CodeGenerationTaskType,
  CodeGenerationStatus,
  CodeLanguage,
  CodeGenerationModel,
} from '../entities/ai-code-generation.entity';

export class CreateCodeGenerationTaskDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(CodeGenerationTaskType)
  taskType: CodeGenerationTaskType;

  @IsEnum(CodeLanguage)
  language: CodeLanguage;

  @IsOptional()
  @IsEnum(CodeGenerationModel)
  model?: CodeGenerationModel;

  @IsOptional()
  @IsString()
  prompt?: string;

  @IsOptional()
  @IsString()
  context?: string;

  @IsOptional()
  @IsString()
  inputCode?: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  parentTaskId?: string;

  @IsOptional()
  @IsUUID()
  sessionId?: string;
}

export class UpdateCodeGenerationTaskDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CodeGenerationStatus)
  status?: CodeGenerationStatus;

  @IsOptional()
  @IsString()
  generatedCode?: string;

  @IsOptional()
  @IsObject()
  generatedFiles?: Record<string, string>;

  @IsOptional()
  @IsObject()
  reviewFeedback?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  qualityScore?: number;

  @IsOptional()
  @IsObject()
  qualityMetrics?: Record<string, any>;

  @IsOptional()
  @IsArray()
  securityIssues?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  performanceSuggestions?: Record<string, any>[];

  @IsOptional()
  @IsBoolean()
  isApplied?: boolean;

  @IsOptional()
  @IsUUID()
  appliedBy?: string;

  @IsOptional()
  @IsString()
  errorMessage?: string;

  @IsOptional()
  @IsObject()
  errorDetails?: Record<string, any>;
}

export class ApplyCodeGenerationTaskDto {
  @IsUUID()
  appliedBy: string;

  @IsOptional()
  @IsObject()
  modifications?: Record<string, any>;
}

export class ReviewCodeGenerationTaskDto {
  @IsUUID()
  reviewedBy: string;

  @IsOptional()
  @IsString()
  reviewNotes?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  qualityScore?: number;

  @IsOptional()
  @IsObject()
  qualityMetrics?: Record<string, any>;
}

export class CreateCodeGenerationTemplateDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(CodeGenerationTaskType)
  taskType: CodeGenerationTaskType;

  @IsEnum(CodeLanguage)
  language: CodeLanguage;

  @IsString()
  systemPrompt: string;

  @IsOptional()
  @IsString()
  userPromptTemplate?: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsArray()
  examples?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  validationRules?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class UpdateCodeGenerationTemplateDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  systemPrompt?: string;

  @IsOptional()
  @IsString()
  userPromptTemplate?: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsArray()
  examples?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  validationRules?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class CreateCodeReviewSessionDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @Length(1, 100)
  repositoryId: string;

  @IsString()
  @Length(1, 100)
  repositoryUrl: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  pullRequestId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  pullRequestUrl?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  branchName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  baseBranch?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  commitSha?: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  rules?: Record<string, any>;
}

export class UpdateCodeReviewSessionDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CodeGenerationStatus)
  status?: CodeGenerationStatus;

  @IsOptional()
  @IsObject()
  findings?: Record<string, any>[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  filesAnalyzed?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  linesAnalyzed?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  issuesFound?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  criticalIssues?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  highIssues?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  mediumIssues?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lowIssues?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  infoIssues?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  overallScore?: number;

  @IsOptional()
  @IsObject()
  summary?: Record<string, any>;
}

export class CreateArchitectureAnalysisDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @Length(1, 100)
  repositoryId: string;

  @IsString()
  @Length(1, 100)
  repositoryUrl: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  branchName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  commitSha?: string;
}

export class UpdateArchitectureAnalysisDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CodeGenerationStatus)
  status?: CodeGenerationStatus;

  @IsOptional()
  @IsObject()
  architectureOverview?: Record<string, any>;

  @IsOptional()
  @IsArray()
  components?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  dependencies?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  patterns?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  antiPatterns?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  recommendations?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  risks?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  metrics?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maintainabilityScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  scalabilityScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  securityScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  performanceScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  overallScore?: number;
}

export class CodeGenerationTaskFilterDto {
  @IsOptional()
  @IsEnum(CodeGenerationStatus)
  status?: CodeGenerationStatus;

  @IsOptional()
  @IsEnum(CodeGenerationTaskType)
  taskType?: CodeGenerationTaskType;

  @IsOptional()
  @IsEnum(CodeLanguage)
  language?: CodeLanguage;

  @IsOptional()
  @IsEnum(CodeGenerationModel)
  model?: CodeGenerationModel;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @IsOptional()
  @IsUUID()
  parentTaskId?: string;

  @IsOptional()
  @IsBoolean()
  isApplied?: boolean;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CodeReviewSessionFilterDto {
  @IsOptional()
  @IsEnum(CodeGenerationStatus)
  status?: CodeGenerationStatus;

  @IsOptional()
  @IsString()
  repositoryId?: string;

  @IsOptional()
  @IsString()
  pullRequestId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class ArchitectureAnalysisFilterDto {
  @IsOptional()
  @IsEnum(CodeGenerationStatus)
  status?: CodeGenerationStatus;

  @IsOptional()
  @IsString()
  repositoryId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class TemplateFilterDto {
  @IsOptional()
  @IsEnum(CodeGenerationTaskType)
  taskType?: CodeGenerationTaskType;

  @IsOptional()
  @IsEnum(CodeLanguage)
  language?: CodeLanguage;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsUUID()
  authorId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class AnalyticsFilterDto {
  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsEnum(CodeGenerationTaskType)
  taskType?: CodeGenerationTaskType;

  @IsOptional()
  @IsEnum(CodeLanguage)
  language?: CodeLanguage;

  @IsOptional()
  @IsUUID()
  organizationId?: string;
}

export class BatchCodeGenerationDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateCodeGenerationTaskDto)
  tasks: CreateCodeGenerationTaskDto[];

  @IsOptional()
  @IsBoolean()
  parallel?: boolean = true;
}

export class CodeGenerationResultDto {
  id: string;
  name: string;
  taskType: CodeGenerationTaskType;
  status: CodeGenerationStatus;
  language: CodeLanguage;
  generatedCode?: string;
  generatedFiles?: Record<string, string>;
  qualityScore?: number;
  tokensUsed: number;
  cost: number;
  durationMs: number;
  createdAt: Date;
  completedAt?: Date;
}

export class CodeReviewResultDto {
  id: string;
  name: string;
  status: CodeGenerationStatus;
  repositoryId: string;
  pullRequestId?: string;
  filesAnalyzed: number;
  linesAnalyzed: number;
  issuesFound: number;
  criticalIssues: number;
  highIssues: number;
  mediumIssues: number;
  lowIssues: number;
  infoIssues: number;
  overallScore?: number;
  findings: Record<string, any>[];
  createdAt: Date;
  completedAt?: Date;
}

export class ArchitectureAnalysisResultDto {
  id: string;
  name: string;
  status: CodeGenerationStatus;
  repositoryId: string;
  architectureOverview?: Record<string, any>;
  components?: Record<string, any>[];
  dependencies?: Record<string, any>[];
  patterns?: Record<string, any>[];
  antiPatterns?: Record<string, any>[];
  recommendations?: Record<string, any>[];
  risks?: Record<string, any>[];
  maintainabilityScore?: number;
  scalabilityScore?: number;
  securityScore?: number;
  performanceScore?: number;
  overallScore?: number;
  createdAt: Date;
  completedAt?: Date;
}