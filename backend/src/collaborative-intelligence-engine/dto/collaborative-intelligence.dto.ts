import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  ValidateNested,
  IsArray,
  IsNumber,
  IsInt,
  IsUrl,
  Min,
  Max,
  IsBoolean,
  IsDate,
  IsEmail,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SessionType,
  SessionStatus,
  ParticipantRole,
  ArtifactType,
  ArtifactStatus,
  VotingMethod,
} from '../entities/collaborative-intelligence.entity';

export class SessionAgendaItemDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  durationMinutes?: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  order: number;

  @ApiProperty()
  @IsEnum(['pending', 'active', 'completed', 'skipped'])
  status: 'pending' | 'active' | 'completed' | 'skipped';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  artifacts?: string[];
}

export class SessionConfigurationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxParticipants?: number = 50;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowAnonymous?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireAuth?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  votingEnabled?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(VotingMethod)
  defaultVotingMethod?: VotingMethod = VotingMethod.MAJORITY;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  realTimeCursors?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  chatEnabled?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  recordingEnabled?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  transcriptionEnabled?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aiAssistanceEnabled?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  aiModel?: string = 'gpt-4';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  language?: string = 'en';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string = 'UTC';
}

export class SessionMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  organizerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  organizerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['public', 'internal', 'confidential', 'restricted'])
  confidentialityLevel?: 'public' | 'internal' | 'confidential' | 'restricted';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceLabels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  documentationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  meetingLink?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  calendarEventId?: string;
}

export class CreateSessionDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: SessionType })
  @IsEnum(SessionType)
  type: SessionType;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => SessionAgendaItemDto)
  agenda?: SessionAgendaItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SessionConfigurationDto)
  configuration?: SessionConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SessionMetadataDto)
  metadata?: SessionMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduledAt?: Date;
}

export class UpdateSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: SessionType })
  @IsOptional()
  @IsEnum(SessionType)
  type?: SessionType;

  @ApiPropertyOptional({ enum: SessionStatus })
  @IsOptional()
  @IsEnum(SessionStatus)
  status?: SessionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => SessionAgendaItemDto)
  agenda?: SessionAgendaItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SessionConfigurationDto)
  configuration?: SessionConfigurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SessionMetadataDto)
  metadata?: SessionMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduledAt?: Date;
}

export class SessionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: SessionType })
  @IsOptional()
  @IsEnum(SessionType)
  type?: SessionType;

  @ApiPropertyOptional({ enum: SessionStatus })
  @IsOptional()
  @IsEnum(SessionStatus)
  status?: SessionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  organizerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduledFrom?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  scheduledTo?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

export class ParticipantPermissionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canCreateArtifacts?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canVote?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canComment?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canFacilitate?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canManageParticipants?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canEditAgenda?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canExportData?: boolean = false;
}

export class ParticipantMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  expertise?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(10)
  votingWeight?: number = 1;
}

export class AddParticipantDto {
  @ApiProperty()
  @IsString()
  userId: string;

  @ApiProperty()
  @IsString()
  userName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  userEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  userAvatar?: string;

  @ApiProperty({ enum: ParticipantRole })
  @IsEnum(ParticipantRole)
  role: ParticipantRole;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ParticipantPermissionsDto)
  permissions?: ParticipantPermissionsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ParticipantMetadataDto)
  metadata?: ParticipantMetadataDto;
}

export class UpdateParticipantDto {
  @ApiPropertyOptional({ enum: ParticipantRole })
  @IsOptional()
  @IsEnum(ParticipantRole)
  role?: ParticipantRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ParticipantPermissionsDto)
  permissions?: ParticipantPermissionsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ParticipantMetadataDto)
  metadata?: ParticipantMetadataDto;
}

export class ArtifactDataDto {
  @ApiProperty()
  @IsObject()
  data: Record<string, any>;
}

export class ArtifactPositioningDto {
  @ApiProperty()
  @IsNumber()
  x: number;

  @ApiProperty()
  @IsNumber()
  y: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  height?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  zIndex?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pageId?: string;
}

export class ArtifactMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  priority?: 'low' | 'medium' | 'high' | 'critical';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assigneeName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  dueDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedArtifacts?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  parentArtifactId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  votingEnabled?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(VotingMethod)
  votingMethod?: VotingMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  voteOptions?: Array<{ id: string; label: string; description?: string }>;
}

export class CreateArtifactDto {
  @ApiProperty()
  @IsUUID()
  sessionId: string;

  @ApiProperty({ enum: ArtifactType })
  @IsEnum(ArtifactType)
  type: ArtifactType;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ArtifactDataDto)
  data?: ArtifactDataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ArtifactPositioningDto)
  positioning?: ArtifactPositioningDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  styling?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ArtifactMetadataDto)
  metadata?: ArtifactMetadataDto;
}

export class UpdateArtifactDto {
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
  @ValidateNested()
  @Type(() => ArtifactDataDto)
  data?: ArtifactDataDto;

  @ApiPropertyOptional({ enum: ArtifactStatus })
  @IsOptional()
  @IsEnum(ArtifactStatus)
  status?: ArtifactStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ArtifactPositioningDto)
  positioning?: ArtifactPositioningDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  styling?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ArtifactMetadataDto)
  metadata?: ArtifactMetadataDto;
}

export class VoteDto {
  @ApiProperty()
  @IsUUID()
  sessionId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  artifactId?: string;

  @ApiProperty()
  @IsObject()
  vote: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(10)
  weight?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  comment?: string;
}

export class CommentDto {
  @ApiProperty()
  @IsUUID()
  sessionId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  artifactId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentCommentId?: string;

  @ApiProperty()
  @IsString()
  content: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mentions?: string[];
}

export class ReactionDto {
  @ApiProperty()
  @IsUUID()
  commentId: string;

  @ApiProperty()
  @IsString()
  emoji: string;

  @ApiProperty()
  @IsString()
  userId: string;

  @ApiProperty()
  @IsString()
  userName: string;
}

export class CursorPositionDto {
  @ApiProperty()
  @IsUUID()
  sessionId: string;

  @ApiProperty()
  @IsString()
  userId: string;

  @ApiProperty()
  @IsString()
  userName: string;

  @ApiProperty()
  @IsNumber()
  x: number;

  @ApiProperty()
  @IsNumber()
  y: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  artifactId?: string;
}

export class PresenceUpdateDto {
  @ApiProperty()
  @IsUUID()
  sessionId: string;

  @ApiProperty()
  @IsString()
  userId: string;

  @ApiProperty()
  @IsEnum(['online', 'away', 'offline', 'presenting'])
  status: 'online' | 'away' | 'offline' | 'presenting';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  x?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  y?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  artifactId?: string;
}

export class AIInsightRequestDto {
  @ApiProperty()
  @IsUUID()
  sessionId: string;

  @ApiProperty()
  @IsEnum([
    'summary',
    'action_items',
    'decisions',
    'risks',
    'sentiment',
    'participation',
    'topic_clustering',
    'anomaly_detection',
    'recommendation',
    'conflict_detection',
  ])
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  artifactIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;
}

export class ExportSessionDto {
  @ApiProperty()
  @IsUUID()
  sessionId: string;

  @ApiProperty()
  @IsEnum(['pdf', 'markdown', 'json', 'csv', 'docx'])
  format: 'pdf' | 'markdown' | 'json' | 'csv' | 'docx';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  include?: Array<'agenda' | 'artifacts' | 'votes' | 'comments' | 'activities' | 'participants' | 'ai_insights'>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeResolved?: boolean = true;
}