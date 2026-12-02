import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsNumber,
  IsUUID,
} from 'class-validator';
import { EventType, EventPriority } from '../entities/supply-chain-event.entity';

export class CreateSupplyChainEventDto {
  @IsString()
  eventId: string;

  @IsUUID()
  sourceNodeId: string;

  @IsOptional()
  @IsUUID()
  relatedNodeId?: string;

  @IsEnum(EventType)
  eventType: EventType;

  @IsOptional()
  @IsEnum(EventPriority)
  priority?: EventPriority;

  @IsObject()
  payload: Record<string, any>;

  @IsOptional()
  @IsObject()
  impact?: {
    estimatedCost?: number;
    estimatedDelayHours?: number;
    affectedNodes?: string[];
    affectedOrders?: string[];
    affectedShipments?: string[];
  };
}