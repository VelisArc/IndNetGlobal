import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  ValidateNested,
  IsNumber,
  IsBoolean,
  Min,
  Max,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';

import {
  WorkflowTemplateCategory,
  TemplateStatus,
  TemplateVisibility,
} from '../entities/workflow-template.entity';

export class PositionDto {
  @ApiProperty()
  @IsNumber()
  x: number;

  @ApiProperty()
  @IsNumber()
  y: number;
}

export class NodeDefinitionDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PositionDto)
  position?: PositionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  inputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  outputSchema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  retryConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1000)
  timeoutMs?: number;
}

export class EdgeDefinitionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty()
  @IsUUID()
  source: string;

  @ApiProperty()
  @IsUUID()
  target: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourcePort?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetPort?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  condition?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  label?: string;
}

export class VariableDefinitionDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validation?: Record<string, any>;
}

export class TriggerDefinitionDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;
}

export class WorkflowDefinitionDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NodeDefinitionDto)
  nodes: NodeDefinitionDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EdgeDefinitionDto)
  edges: EdgeDefinitionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, VariableDefinitionDto>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TriggerDefinitionDto)
  triggers?: TriggerDefinitionDto[];
}

export class ViewportDto {
  @ApiProperty()
  @IsNumber()
  x: number;

  @ApiProperty()
  @IsNumber()
  y: number;

  @ApiProperty()
  @IsNumber()
  @Min(0.1)
  @Max(5)
  zoom: number;
}

export class GridConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(5)
  @Max(100)
  size: number;
}

export class CanvasSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  viewport?: ViewportDto;

  @ApiPropertyOptional()
  @IsOptional()
  grid?: GridConfigDto;

  @ApiPropertyOptional({ enum: ['light', 'dark', 'auto'] })
  @IsOptional()
  @IsString()
  theme?: 'light' | 'dark' | 'auto';
}

export class CanvasGroupDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  color: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  nodes: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  collapsed?: boolean;
}

export class CanvasAnnotationDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  text: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  position?: { x: number; y: number };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;
}

export class CanvasConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ViewportDto)
  viewport?: ViewportDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GridConfigDto)
  grid?: GridConfigDto;

  @ApiPropertyOptional({ enum: ['light', 'dark', 'auto'] })
  @IsOptional()
  @IsString()
  theme?: 'light' | 'dark' | 'auto';

  @ApiPropertyOptional({ description: 'Canvas settings persisted on the template entity' })
  @IsOptional()
  @ValidateNested()
  @Type(() => CanvasSettingsDto)
  canvas?: CanvasSettingsDto;

  @ApiPropertyOptional({ type: () => [CanvasGroupDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CanvasGroupDto)
  groups?: CanvasGroupDto[];

  @ApiPropertyOptional({ type: () => [CanvasAnnotationDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CanvasAnnotationDto)
  annotations?: CanvasAnnotationDto[];
}

export class GroupConfigDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  color: string;

  @ApiProperty()
  @IsArray()
  @IsUUID('4', { each: true })
  nodes: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  collapsed?: boolean;
}

export class AnnotationConfigDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  text: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PositionDto)
  position: PositionDto;

  @ApiProperty()
  @IsString()
  color: string;
}

export class OptionDto {
  @ApiProperty()
  value: any;

  @ApiProperty()
  @IsString()
  label: string;
}

export class ValidationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pattern?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  min?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  max?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  minLength?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxLength?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customValidator?: string | null;
}

export class ParameterDto {
  @ApiProperty()
  @IsString()
  key: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'select', 'multiselect', 'date', 'datetime', 'json', 'file'] })
  @IsString()
  type: 'string' | 'number' | 'boolean' | 'select' | 'multiselect' | 'date' | 'datetime' | 'json' | 'file';

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options?: OptionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ValidationDto)
  validation?: ValidationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dependsOn?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  showIf?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  group?: string | null;
}

export class DocumentationSectionDto {
  @ApiProperty()
  @IsString()
  section: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  content: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  order: number;

  @ApiProperty({ enum: ['markdown', 'html', 'video', 'image', 'code'] })
  @IsString()
  type: 'markdown' | 'html' | 'video' | 'image' | 'code';
}

export class UseCaseDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  industry: string;

  @ApiProperty({ enum: ['simple', 'medium', 'complex'] })
  @IsString()
  complexity: 'simple' | 'medium' | 'complex';

  @ApiProperty()
  @IsNumber()
  @Min(1)
  estimatedTimeMinutes: number;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  prerequisites: string[];

  @ApiProperty()
  @IsObject()
  exampleInput: Record<string, any>;

  @ApiProperty()
  @IsObject()
  expectedOutput: Record<string, any>;
}

export class ConnectorRequirementDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  setupInstructions: string;
}

export class PermissionRequirementDto {
  @ApiProperty()
  @IsString()
  permission: string;
}

export class EnvVarRequirementDto {
  @ApiProperty()
  @IsString()
  key: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  defaultValue?: string | null;

  @ApiProperty()
  @IsBoolean()
  sensitive: boolean;
}

export class ExternalServiceRequirementDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  url: string;

  @ApiProperty()
  @IsString()
  authType: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;
}

export class RequirementsDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConnectorRequirementDto)
  connectors: ConnectorRequirementDto[];

  @ApiProperty({ description: 'Permission identifiers; templates persist plain strings' })
  @IsArray()
  permissions: string[] | PermissionRequirementDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EnvVarRequirementDto)
  environmentVariables: EnvVarRequirementDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExternalServiceRequirementDto)
  externalServices: ExternalServiceRequirementDto[];

  @ApiProperty()
  @IsString()
  minVersion: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  dependencies: string[];
}

export class AssertionDto {
  @ApiProperty()
  @IsString()
  path: string;

  @ApiProperty({ enum: ['equals', 'contains', 'exists', 'gt', 'lt', 'regex', 'custom'] })
  @IsString()
  operator: string;

  @ApiProperty()
  expected: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customFn?: string | null;
}

export class TestCaseDto {
  @ApiPropertyOptional({ description: 'Identifier for persisted test cases; template definitions omit it' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsObject()
  input: Record<string, any>;

  @ApiProperty()
  @IsObject()
  expectedOutput: Record<string, any>;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssertionDto)
  assertions: AssertionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  setup?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  teardown?: Record<string, any>;
}

export class TestingConfigDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TestCaseDto)
  testCases: TestCaseDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  mockData?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  coverageTarget?: number;
}

export class VersionDto {
  @ApiProperty()
  @IsString()
  version: string;

  @ApiProperty()
  @IsString()
  changelog: string;

  @ApiProperty()
  @IsString()
  createdAt: string;

  @ApiProperty()
  @IsString()
  createdBy: string;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  downloadCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  breakingChanges?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  migrationGuide?: string | null;
}

export class VersioningConfigDto {
  @ApiProperty()
  @IsString()
  currentVersion: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VersionDto)
  versions: VersionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoUpdate?: boolean;

  @ApiPropertyOptional({ enum: ['stable', 'beta', 'alpha'] })
  @IsOptional()
  @IsString()
  updateChannel?: 'stable' | 'beta' | 'alpha';
}

export class SlaConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(168)
  responseTimeHours: number;

  @ApiProperty()
  @IsNumber()
  @Min(90)
  @Max(100)
  uptimePercent: number;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  supportChannels: string[];
}

export class PublisherDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  email: string;

  @ApiProperty()
  @IsString()
  website: string;

  @ApiProperty()
  @IsBoolean()
  verified: boolean;
}

export class MarketplaceConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  price: number;

  @ApiProperty()
  @IsString()
  currency: string;

  @ApiProperty({ enum: ['free', 'one_time', 'subscription', 'usage_based', 'tiered'] })
  @IsString()
  pricingModel: 'free' | 'one_time' | 'subscription' | 'usage_based' | 'tiered';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(365)
  trialDays?: number;

  @ApiProperty()
  @IsString()
  license: string;

  @ApiProperty({ enum: ['community', 'standard', 'premium', 'enterprise'] })
  @IsString()
  supportLevel: 'community' | 'standard' | 'premium' | 'enterprise';

  @ApiProperty()
  @ValidateNested()
  @Type(() => SlaConfigDto)
  sla: SlaConfigDto;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  categories: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  verified?: boolean;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PublisherDto)
  publisher: PublisherDto;
}

export class CreateTemplateDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(100)
  category: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => WorkflowDefinitionDto)
  definition: WorkflowDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CanvasConfigDto)
  ui?: CanvasConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters?: ParameterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DocumentationSectionDto)
  documentation?: DocumentationSectionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UseCaseDto)
  useCases?: UseCaseDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RequirementsDto)
  requirements?: RequirementsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TestingConfigDto)
  testing?: TestingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersioningConfigDto)
  versioning?: VersioningConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MarketplaceConfigDto)
  marketplace?: MarketplaceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Min(1)
  @Max(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Min(1)
  @Max(100)
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowDefinitionDto)
  definition?: WorkflowDefinitionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CanvasConfigDto)
  ui?: CanvasConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters?: ParameterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DocumentationSectionDto)
  documentation?: DocumentationSectionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UseCaseDto)
  useCases?: UseCaseDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RequirementsDto)
  requirements?: RequirementsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TestingConfigDto)
  testing?: TestingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class InstallTemplateDto {
  @ApiProperty()
  @IsUUID()
  templateId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workflowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Min(1)
  @Max(255)
  workflowName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customizations?: Record<string, any>;
}

export class CreateCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(100)
  key: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Max(50)
  icon?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Max(7)
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class BreakpointDto {
  @ApiProperty()
  @IsUUID()
  nodeId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  condition?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  hitCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logExpression?: string | null;
}

export class WatchExpressionDto {
  @ApiProperty()
  @IsString()
  expression: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class CreateDebugSessionDto {
  @ApiProperty()
  @IsUUID()
  workflowId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  executionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BreakpointDto)
  breakpoints?: BreakpointDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WatchExpressionDto)
  watchExpressions?: WatchExpressionDto[];
}

export class CreateTestRunDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workflowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TestCaseDto)
  testCases: TestCaseDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  environment?: Record<string, any>;
}

export class TemplateQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ enum: TemplateStatus })
  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @ApiPropertyOptional({ enum: TemplateVisibility })
  @IsOptional()
  @IsEnum(TemplateVisibility)
  visibility?: TemplateVisibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class ReviewDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pros?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cons?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  ratings?: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  useCase?: Record<string, any>;
}

export class DebugSessionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workflowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class TestRunQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workflowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class TemplateResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  category: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty({ enum: TemplateStatus })
  status: TemplateStatus;

  @ApiProperty({ enum: TemplateVisibility })
  visibility: TemplateVisibility;

  @ApiProperty()
  definition: WorkflowDefinitionDto;

  @ApiProperty()
  ui: CanvasConfigDto;

  @ApiProperty()
  parameters: ParameterDto[];

  @ApiProperty()
  documentation: DocumentationSectionDto[];

  @ApiProperty()
  useCases: UseCaseDto[];

  @ApiProperty()
  requirements: RequirementsDto;

  @ApiProperty()
  testing: TestingConfigDto;

  @ApiProperty()
  versioning: VersioningConfigDto;

  @ApiProperty()
  marketplace: MarketplaceConfigDto;

  @ApiProperty()
  downloadCount: number;

  @ApiProperty()
  installCount: number;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty()
  forkCount: number;

  @ApiProperty()
  starCount: number;

  @ApiProperty()
  viewCount: number;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  publishedAt?: Date;

  @ApiPropertyOptional()
  lastUpdatedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class InstallationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  templateId: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  installedById: string;

  @ApiPropertyOptional()
  workflowId?: string;

  @ApiProperty()
  version: string;

  @ApiProperty()
  parameters: Record<string, any>;

  @ApiProperty()
  customizations: Record<string, any>;

  @ApiProperty()
  status: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  uninstalledAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class CategoryResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  organizationId?: string;

  @ApiPropertyOptional()
  parentId?: string;

  @ApiProperty()
  key: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiPropertyOptional()
  icon?: string;

  @ApiPropertyOptional()
  color?: string;

  @ApiProperty()
  order: number;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class DebugSessionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  workflowId: string;

  @ApiPropertyOptional()
  executionId?: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  userId: string;

  @ApiProperty()
  breakpoints: BreakpointDto[];

  @ApiProperty()
  watchExpressions: WatchExpressionDto[];

  @ApiProperty()
  callStack: Record<string, any>[];

  @ApiProperty()
  variables: Record<string, any>;

  @ApiProperty()
  stepHistory: Record<string, any>[];

  @ApiProperty()
  status: string;

  @ApiProperty()
  config: Record<string, any>;

  @ApiProperty()
  totalSteps: number;

  @ApiProperty()
  currentStep: number;

  @ApiPropertyOptional()
  startedAt?: Date;

  @ApiPropertyOptional()
  completedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class TestRunResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  workflowId?: string;

  @ApiPropertyOptional()
  templateId?: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  triggeredById: string;

  @ApiProperty()
  testCases: TestCaseDto[];

  @ApiProperty()
  results: Record<string, any>;

  @ApiProperty()
  status: string;

  @ApiProperty()
  environment: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  startedAt?: Date;

  @ApiPropertyOptional()
  completedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PaginatedResponseDto<T> {
  @ApiProperty()
  data: T[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
