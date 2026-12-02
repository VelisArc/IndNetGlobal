import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsObject,
  IsUUID,
} from 'class-validator';
import { EdgeType, EdgeStatus } from '../entities/supply-chain-edge.entity';

export class CreateSupplyChainEdgeDto {
  @IsString()
  edgeId: string;

  @IsUUID()
  fromNodeId: string;

  @IsUUID()
  toNodeId: string;

  @IsEnum(EdgeType)
  edgeType: EdgeType;

  @IsOptional()
  @IsEnum(EdgeStatus)
  status?: EdgeStatus;

  @IsOptional()
  @IsNumber()
  capacity?: number;

  @IsOptional()
  @IsNumber()
  utilization?: number;

  @IsOptional()
  @IsNumber()
  leadTimeDays?: number;

  @IsOptional()
  @IsNumber()
  cost?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsObject()
  constraints?: Record<string, any>;

  @IsOptional()
  @IsObject()
  performanceMetrics?: {
    onTimeDeliveryRate?: number;
    qualityScore?: number;
    costVariance?: number;
    leadTimeVariance?: number;
  };
}