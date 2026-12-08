import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
  IsObject,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CollaborationRole, CollaborationPermission, CommentType, CommentStatus } from '../entities/workflow-collaboration.entity';

export class WorkflowCollaborationDto {
  @IsString()
  templateId: string;

  @IsString()
  userId: string;

  @IsEnum(CollaborationRole)
  role: CollaborationRole;

  @IsOptional()
  @IsArray()
  @IsEnum(CollaborationPermission, { each: true })
  permissions?: CollaborationPermission[];

  @IsOptional()
  @IsString()
  invitedById?: string;
}

export class UpdateCollaborationDto {
  @IsOptional()
  @IsEnum(CollaborationRole)
  role?: CollaborationRole;

  @IsOptional()
  @IsArray()
  @IsEnum(CollaborationPermission, { each: true })
  permissions?: CollaborationPermission[];

  @IsOptional()
  @IsString()
  status?: 'active' | 'pending' | 'revoked' | 'expired';
}

export class CreateCommentDto {
  @IsString()
  templateId: string;

  @IsOptional()
  @IsString()
  versionId?: string;

  @IsString()
  authorId: string;

  @IsString()
  content: string;

  @IsOptional()
  @IsEnum(CommentType)
  type?: CommentType;

  @IsOptional()
  @IsString()
  parentCommentId?: string;

  @IsOptional()
  @IsObject()
  position?: { nodeId: string; x: number; y: number };

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mentions?: string[];
}

export class UpdateCommentDto {
  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsEnum(CommentStatus)
  status?: CommentStatus;

  @IsOptional()
  @IsBoolean()
  isResolved?: boolean;
}

export class CommentQueryDto {
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsUUID()
  versionId?: string;

  @IsOptional()
  @IsUUID()
  authorId?: string;

  @IsOptional()
  @IsEnum(CommentType)
  type?: CommentType;

  @IsOptional()
  @IsEnum(CommentStatus)
  status?: CommentStatus;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

export class WorkflowReviewDto {
  @IsString()
  templateId: string;

  @IsString()
  reviewerId: string;

  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  comment: string;

  @IsOptional()
  @IsObject()
  pros?: string[];

  @IsOptional()
  @IsObject()
  cons?: string[];
}

export class ReviewQueryDto {
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsUUID()
  reviewerId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}