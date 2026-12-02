import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsObject,
  IsUUID,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { NodeType, NodeStatus } from '../entities/supply-chain-node.entity';

export class CreateSupplyChainNodeDto {
  @IsString()
  nodeId: string;

  @IsString()
  nodeName: string;

  @IsEnum(NodeType)
  nodeType: NodeType;

  @IsOptional()
  @IsEnum(NodeStatus)
  status?: NodeStatus;

  @IsOptional()
  @IsObject()
  location?: {
    latitude?: number;
    longitude?: number;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
  };

  @IsOptional()
  @IsArray()
  capabilities?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  metrics?: {
    capacity?: number;
    utilization?: number;
    leadTime?: number;
    qualityScore?: number;
    reliabilityScore?: number;
    carbonFootprint?: number;
  };

  @IsOptional()
  @IsNumber()
  tierLevel?: number;

  @IsOptional()
  @IsString()
  riskLevel?: string;

  @IsOptional()
  @IsNumber()
  riskScore?: number;

  @IsOptional()
  @IsUUID()
  parentNodeId?: string;

  @IsOptional()
  @IsObject()
  attributes?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  supplierProfileId?: string;
}