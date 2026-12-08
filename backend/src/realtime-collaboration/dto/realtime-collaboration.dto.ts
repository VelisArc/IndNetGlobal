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
  CollaborationSessionType,
  SessionStatus,
  ParticipantRole,
  ParticipantStatus,
  OperationType,
  CommentStatus,
  CommentType,
  PresenceEventType,
} from '../entities/realtime-collaboration.entity';

export class PermissionsDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  canEdit: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  canComment: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  canViewHistory: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  canManageParticipants: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  canExport: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  canPresent: string[];
}

export class FeaturesDto {
  @ApiProperty()
  @IsBoolean()
  cursors: boolean;

  @ApiProperty()
  @IsBoolean()
  selections: boolean;

  @ApiProperty()
  @IsBoolean()
  presence: boolean;

  @ApiProperty()
  @IsBoolean()
  chat: boolean;

  @ApiProperty()
  @IsBoolean()
  voice: boolean;

  @ApiProperty()
  @IsBoolean()
  video: boolean;

  @ApiProperty()
  @IsBoolean()
  screenShare: boolean;

  @ApiProperty()
  @IsBoolean()
  whiteboard: boolean;

  @ApiProperty()
  @IsBoolean()
  annotations: boolean;

  @ApiProperty()
  @IsBoolean()
  versionHistory: boolean;

  @ApiProperty()
  @IsBoolean()
  export: boolean;

  @ApiProperty()
  @IsBoolean()
  print: boolean;

  @ApiProperty()
  @IsBoolean()
  copyPaste: boolean;

  @ApiProperty()
  @IsBoolean()
  undoRedo: boolean;

  @ApiProperty()
  @IsBoolean()
  findReplace: boolean;

  @ApiProperty()
  @IsBoolean()
  spellCheck: boolean;

  @ApiProperty()
  @IsBoolean()
  autoComplete: boolean;

  @ApiProperty()
  @IsBoolean()
  snippets: boolean;

  @ApiProperty()
  @IsBoolean()
  templates: boolean;
}

export class SessionSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxParticipants?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowAnonymous?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireAuthentication?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  readOnly?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowComments?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowSuggestions?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  trackChanges?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoSave?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1000)
  autoSaveIntervalMs?: number;

  @ApiPropertyOptional({ enum: ['last_write_wins', 'operational_transform', 'crdt', 'manual', 'custom'] })
  @IsOptional()
  @IsString()
  conflictResolution?: 'last_write_wins' | 'operational_transform' | 'crdt' | 'manual' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PermissionsDto)
  permissions?: PermissionsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FeaturesDto)
  features?: FeaturesDto;
}

export class UISettingsDto {
  @ApiPropertyOptional({ enum: ['light', 'dark', 'auto', 'custom'] })
  @IsOptional()
  @IsString()
  theme?: 'light' | 'dark' | 'auto' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(8)
  @Max(24)
  fontSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fontFamily?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(3)
  lineHeight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showLineNumbers?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showMinimap?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  wordWrap?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(8)
  tabSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(8)
  indentSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  colorScheme?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customCSS?: string | null;
}

export class AIAssistantConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsString()
  model: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  features: string[];

  @ApiProperty()
  @IsNumber()
  @Min(1000)
  @Max(100000)
  contextWindow: number;
}

export class VersionControlConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: ['git', 'svn', 'perforce', 'custom'] })
  @IsString()
  provider: 'git' | 'svn' | 'perforce' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  repository?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoCommit?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  commitMessageTemplate?: string | null;
}

export class ProjectManagementConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsString()
  provider: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taskId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  syncComments?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  syncStatus?: boolean;
}

export class ChannelConfigDto {
  @ApiProperty({ enum: ['slack', 'teams', 'discord', 'email', 'webhook'] })
  @IsString()
  type: 'slack' | 'teams' | 'discord' | 'email' | 'webhook';

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  events: string[];
}

export class CommunicationConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChannelConfigDto)
  channels: ChannelConfigDto[];
}

export class IntegrationsConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AIAssistantConfigDto)
  aiAssistant?: AIAssistantConfigDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VersionControlConfigDto)
  versionControl?: VersionControlConfigDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectManagementConfigDto)
  projectManagement?: ProjectManagementConfigDto | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CommunicationConfigDto)
  communication?: CommunicationConfigDto | null;
}

export class CreateSessionDto {
  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: CollaborationSessionType })
  @IsEnum(CollaborationSessionType)
  type: CollaborationSessionType;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(100)
  resourceType: string;

  @ApiProperty()
  @IsString()
  @Min(1)
  @Max(255)
  resourceId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  initialContent?: Record<string, any>;

  @ApiPropertyOptional({ enum: ['json', 'text', 'markdown', 'html', 'yaml', 'code', 'binary', 'custom'] })
  @IsOptional()
  @IsString()
  format?: 'json' | 'text' | 'markdown' | 'html' | 'yaml' | 'code' | 'binary' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Max(100)
  language?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schema?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SessionSettingsDto)
  settings?: SessionSettingsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => UISettingsDto)
  ui?: UISettingsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => IntegrationsConfigDto)
  integrations?: IntegrationsConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateSessionDto {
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
  @ValidateNested()
  @Type(() => SessionSettingsDto)
  settings?: SessionSettingsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => UISettingsDto)
  ui?: UISettingsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => IntegrationsConfigDto)
  integrations?: IntegrationsConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class DeviceInfoDto {
  @ApiProperty({ enum: ['desktop', 'tablet', 'mobile'] })
  @IsString()
  type: 'desktop' | 'tablet' | 'mobile';

  @ApiProperty()
  @IsString()
  os: string;

  @ApiProperty()
  @IsString()
  browser: string;

  @ApiProperty()
  @IsString()
  screenResolution: string;

  @ApiProperty()
  @IsString()
  timezone: string;

  @ApiProperty()
  @IsString()
  locale: string;
}

export class JoinSessionDto {
  @ApiPropertyOptional({ enum: ParticipantRole })
  @IsOptional()
  @IsEnum(ParticipantRole)
  role?: ParticipantRole;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceInfoDto)
  device?: DeviceInfoDto;
}

export class RichContentDto {
  @ApiProperty({ enum: ['markdown', 'html', 'plain', 'slate', 'prosemirror', 'quill'] })
  @IsString()
  format: 'markdown' | 'html' | 'plain' | 'slate' | 'prosemirror' | 'quill';

  @ApiProperty()
  @IsArray()
  nodes: any[];
}

export class PositionDto {
  @ApiProperty()
  @IsNumber()
  line: number;

  @ApiProperty()
  @IsNumber()
  column: number;
}

export class RangeDto {
  @ApiProperty()
  @ValidateNested()
  @Type(() => PositionDto)
  start: PositionDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PositionDto)
  end: PositionDto;
}

export class ContextDto {
  @ApiProperty()
  @IsString()
  before: string;

  @ApiProperty()
  @IsString()
  after: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  length: number;
}

export class AnchorDto {
  @ApiProperty({ enum: ['position', 'range', 'element', 'selection', 'line', 'custom'] })
  @IsString()
  type: 'position' | 'range' | 'element' | 'selection' | 'line' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PositionDto)
  position?: PositionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RangeDto)
  range?: RangeDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  elementId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  selector?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  path?: string[] | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ContextDto)
  context?: ContextDto | null;
}

export class MentionDto {
  @ApiProperty()
  @IsUUID()
  userId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  position: number;
}

export class AttachmentDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  size: number;

  @ApiProperty()
  @IsString()
  url: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  thumbnailUrl?: string | null;

  @ApiProperty()
  @IsUUID()
  uploadedBy: string;

  @ApiProperty()
  @IsString()
  uploadedAt: string;
}

export class AssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedBy?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dueDate?: string | null;

  @ApiPropertyOptional({ enum: ['low', 'medium', 'high', 'urgent'] })
  @IsOptional()
  @IsString()
  priority?: 'low' | 'medium' | 'high' | 'urgent' | null;
}

export class FormattingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  bold?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  italic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  strikethrough?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  code?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  link?: string | null;
}

export class CreateCommentDto {
  @ApiProperty()
  @IsString()
  content: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RichContentDto)
  contentRich?: RichContentDto;

  @ApiPropertyOptional({ enum: CommentType })
  @IsOptional()
  @IsEnum(CommentType)
  type?: CommentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  threadId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => AnchorDto)
  anchor: AnchorDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MentionDto)
  mentions?: MentionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AssignmentDto)
  assignment?: AssignmentDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FormattingDto)
  formatting?: FormattingDto;
}

export class UpdateCommentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RichContentDto)
  contentRich?: RichContentDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => FormattingDto)
  formatting?: FormattingDto;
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

  @ApiProperty()
  @IsString()
  color: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  opacity: number;
}

export class ZoomConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  @Max(1)
  min: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(100)
  max: number;

  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  @Max(100)
  default: number;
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
  @Min(0.01)
  @Max(100)
  zoom: number;
}

export class CanvasConfigDto {
  @ApiProperty()
  @IsNumber()
  @Min(100)
  @Max(10000)
  width: number;

  @ApiProperty()
  @IsNumber()
  @Min(100)
  @Max(10000)
  height: number;

  @ApiProperty()
  @IsString()
  backgroundColor: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => GridConfigDto)
  grid: GridConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ZoomConfigDto)
  zoom: ZoomConfigDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ViewportDto)
  viewport: ViewportDto;
}

export class WhiteboardObjectDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty({ enum: ['rectangle', 'ellipse', 'line', 'arrow', 'text', 'sticky', 'image', 'shape', 'connector', 'freehand', 'frame', 'group', 'template'] })
  @IsString()
  type: 'rectangle' | 'ellipse' | 'line' | 'arrow' | 'text' | 'sticky' | 'image' | 'shape' | 'connector' | 'freehand' | 'frame' | 'group' | 'template';

  @ApiProperty()
  @IsNumber()
  x: number;

  @ApiProperty()
  @IsNumber()
  y: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  width: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  height: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(360)
  rotation: number;

  @ApiProperty()
  @IsString()
  fill: string;

  @ApiProperty()
  @IsString()
  stroke: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(10)
  strokeWidth: number;

  @ApiProperty({ enum: ['solid', 'dashed', 'dotted'] })
  @IsString()
  strokeStyle: 'solid' | 'dashed' | 'dotted';

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  opacity: number;

  @ApiProperty()
  @IsBoolean()
  visible: boolean;

  @ApiProperty()
  @IsBoolean()
  locked: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  zIndex: number;

  @ApiProperty()
  @IsObject()
  data: Record<string, any>;

  @ApiProperty()
  @IsObject()
  style: Record<string, any>;

  @ApiProperty()
  @IsArray()
  @IsUUID('4', { each: true })
  children: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  constraints?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class TemplateVariableDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'array', 'object'] })
  @IsString()
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiProperty()
  @IsString()
  description: string;
}

export class TemplateDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiProperty()
  @IsString()
  thumbnail: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WhiteboardObjectDto)
  objects: WhiteboardObjectDto[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TemplateVariableDto)
  variables: TemplateVariableDto[];
}

export class StencilDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WhiteboardObjectDto)
  shapes: WhiteboardObjectDto[];
}

export class LayerDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsBoolean()
  visible: boolean;

  @ApiProperty()
  @IsBoolean()
  locked: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  opacity: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  zIndex: number;

  @ApiProperty()
  @IsArray()
  @IsUUID('4', { each: true })
  objects: string[];
}

export class CreateWhiteboardDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CanvasConfigDto)
  canvas?: CanvasConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WhiteboardObjectDto)
  objects?: WhiteboardObjectDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TemplateDto)
  templates?: TemplateDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StencilDto)
  stencils?: StencilDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LayerDto)
  layers?: LayerDto[];
}

export class ReplyToDto {
  @ApiProperty()
  @IsUUID()
  messageId: string;

  @ApiProperty()
  @IsUUID()
  authorId: string;

  @ApiProperty()
  @IsString()
  content: string;
}

export class SendChatMessageDto {
  @ApiProperty()
  @IsString()
  content: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RichContentDto)
  contentRich?: RichContentDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  threadId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MentionDto)
  mentions?: MentionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ReplyToDto)
  replyTo?: ReplyToDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAnnouncement?: boolean;
}

export class SessionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: CollaborationSessionType })
  @IsOptional()
  @IsEnum(CollaborationSessionType)
  type?: CollaborationSessionType;

  @ApiPropertyOptional({ enum: SessionStatus })
  @IsOptional()
  @IsEnum(SessionStatus)
  status?: SessionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resourceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resourceId?: string;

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

export class ParticipantQueryDto {
  @ApiPropertyOptional({ enum: ParticipantStatus })
  @IsOptional()
  @IsEnum(ParticipantStatus)
  status?: ParticipantStatus;

  @ApiPropertyOptional({ enum: ParticipantRole })
  @IsOptional()
  @IsEnum(ParticipantRole)
  role?: ParticipantRole;
}

export class OperationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  participantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  revision?: number;
}

export class CommentQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  threadId?: string;

  @ApiPropertyOptional({ enum: CommentStatus })
  @IsOptional()
  @IsEnum(CommentStatus)
  status?: CommentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  authorId?: string;
}

export class SessionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: CollaborationSessionType })
  type: CollaborationSessionType;

  @ApiProperty()
  resourceType: string;

  @ApiProperty()
  resourceId: string;

  @ApiProperty({ enum: SessionStatus })
  status: SessionStatus;

  @ApiProperty()
  document: Record<string, any>;

  @ApiProperty()
  ot: Record<string, any>;

  @ApiProperty()
  crdt: Record<string, any>;

  @ApiProperty()
  settings: SessionSettingsDto;

  @ApiProperty()
  ui: UISettingsDto;

  @ApiProperty()
  integrations: IntegrationsConfigDto;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  participantCount: number;

  @ApiProperty()
  operationCount: number;

  @ApiProperty()
  commentCount: number;

  @ApiProperty()
  lastActivityAt: Date;

  @ApiPropertyOptional()
  endedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ParticipantResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  sessionId: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  userId?: string;

  @ApiPropertyOptional()
  anonymousName?: string;

  @ApiPropertyOptional()
  anonymousColor?: string;

  @ApiProperty({ enum: ParticipantRole })
  role: ParticipantRole;

  @ApiProperty({ enum: ParticipantStatus })
  status: ParticipantStatus;

  @ApiProperty()
  permissions: {
    canEdit: boolean;
    canComment: boolean;
    canSuggest: boolean;
    canViewHistory: boolean;
    canManageParticipants: boolean;
    canExport: boolean;
    canPresent: boolean;
    canAnnotate: boolean;
    custom: Record<string, boolean>;
  };

  @ApiProperty()
  presence: Record<string, any>;

  @ApiProperty()
  ui: {
    theme: string | null;
    language: string | null;
    fontSize: number | null;
    customSettings: Record<string, any>;
  };

  @ApiProperty()
  stats: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  joinedAt?: Date;

  @ApiPropertyOptional()
  leftAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class OperationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  sessionId: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  clientId: string;

  @ApiPropertyOptional()
  participantId?: string;

  @ApiProperty()
  revision: number;

  @ApiProperty()
  operations: Record<string, any>[];

  @ApiProperty()
  baseOperations: Record<string, any>[];

  @ApiProperty()
  transformedOperations: Record<string, any>[];

  @ApiProperty()
  acknowledged: boolean;

  @ApiProperty()
  applied: boolean;

  @ApiProperty()
  retryCount: number;

  @ApiPropertyOptional()
  error?: string;

  @ApiProperty()
  context: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  timestamp: Date;

  @ApiProperty()
  createdAt: Date;
}

export class CommentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  sessionId: string;

  @ApiPropertyOptional()
  threadId?: string;

  @ApiPropertyOptional()
  parentId?: string;

  @ApiProperty()
  authorId: string;

  @ApiProperty()
  content: string;

  @ApiProperty()
  contentRich: RichContentDto;

  @ApiProperty({ enum: CommentType })
  type: CommentType;

  @ApiProperty({ enum: CommentStatus })
  status: CommentStatus;

  @ApiProperty()
  anchor: AnchorDto;

  @ApiProperty()
  mentions: MentionDto[];

  @ApiProperty()
  attachments: AttachmentDto[];

  @ApiProperty()
  reactions: Record<string, any>;

  @ApiProperty()
  assignment: AssignmentDto;

  @ApiProperty()
  resolution: Record<string, any>;

  @ApiProperty()
  formatting: FormattingDto;

  @ApiProperty()
  replyCount: number;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  editedAt?: Date;

  @ApiPropertyOptional()
  resolvedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class WhiteboardResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  sessionId: string;

  @ApiProperty()
  canvas: CanvasConfigDto;

  @ApiProperty()
  objects: WhiteboardObjectDto[];

  @ApiProperty()
  templates: TemplateDto[];

  @ApiProperty()
  stencils: StencilDto[];

  @ApiProperty()
  layers: LayerDto[];

  @ApiProperty()
  history: Record<string, any>;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ChatMessageResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  sessionId: string;

  @ApiPropertyOptional()
  threadId?: string;

  @ApiProperty()
  authorId: string;

  @ApiProperty()
  content: string;

  @ApiProperty()
  contentRich: RichContentDto;

  @ApiProperty()
  mentions: MentionDto[];

  @ApiProperty()
  attachments: AttachmentDto[];

  @ApiProperty()
  reactions: Record<string, any>;

  @ApiPropertyOptional()
  replyTo?: ReplyToDto | null;

  @ApiProperty()
  isSystem: boolean;

  @ApiProperty()
  isAnnouncement: boolean;

  @ApiProperty()
  metadata: Record<string, any>;

  @ApiPropertyOptional()
  editedAt?: Date;

  @ApiProperty()
  createdAt: Date;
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
