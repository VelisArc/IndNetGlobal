import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  ValidateNested,
  IsUUID,
  IsBoolean,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SwarmMessageTypeEnum } from '../entities/swarm-message.entity';
import type {
  SwarmMessageType,
  SwarmMessagePriority,
} from '../entities/swarm-message.entity';

export class CreateSwarmMessageDto {
  @IsUUID()
  fromAgentId: string;

  @IsOptional()
  @IsUUID()
  toAgentId?: string;

  @IsOptional()
  @IsUUID()
  taskId?: string;

  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @IsEnum(SwarmMessageTypeEnum)
  messageType: SwarmMessageType;

  @IsObject()
  payload: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isBroadcast?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresAck?: boolean;
}

export class SendMessageToSwarmDto {
  @IsUUID()
  swarmId: string;

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  recipientIds?: string[];

  @IsEnum(SwarmMessageTypeEnum)
  messageType: SwarmMessageType;

  @IsObject()
  payload: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  broadcast?: boolean;
}

export class SwarmMessageResponseDto {
  id: string;
  organizationId: string;
  swarmId: string;
  fromAgentId: string;
  toAgentId: string | null;
  taskId: string | null;
  conversationId: string | null;
  messageType: SwarmMessageType;
  priority: SwarmMessagePriority;
  payload: Record<string, any>;
  parentMessageId: string | null;
  deliveryAttempts: number;
  maxDeliveryAttempts: number;
  delivered: boolean;
  deliveredAt: Date | null;
  expiresAt: Date | null;
  errorInfo: Record<string, any> | null;
  readAt: Date | null;
  readBy: string[];
  createdAt: Date;
  updatedAt: Date;
}

export class SwarmMessageQueryDto {
  @IsOptional()
  @IsUUID()
  swarmId?: string;

  @IsOptional()
  @IsUUID()
  taskId?: string;

  @IsOptional()
  @IsUUID()
  fromAgentId?: string;

  @IsOptional()
  @IsUUID()
  toAgentId?: string;

  @IsOptional()
  @IsEnum(SwarmMessageTypeEnum)
  messageType?: SwarmMessageType;

  @IsOptional()
  @IsBoolean()
  delivered?: boolean;

  @IsOptional()
  @IsBoolean()
  unread?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  conversationId?: string;
}