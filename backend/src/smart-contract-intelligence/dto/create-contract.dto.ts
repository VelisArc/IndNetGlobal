import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ContractType,
  ContractStatus,
  AuditStatus,
  ContractRiskLevel,
} from '../entities';

export class CreateContractDto {
  @ApiProperty()
  @IsString()
  contract_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ContractType })
  @IsEnum(ContractType)
  contract_type: ContractType;

  @ApiPropertyOptional({ enum: ContractStatus })
  @IsOptional()
  @IsEnum(ContractStatus)
  status?: ContractStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  blockchain_network?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contract_address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transaction_hash?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  block_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bytecode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  abi?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  constructor_args?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  functions?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  events?: any[];

  @ApiPropertyOptional({ enum: AuditStatus })
  @IsOptional()
  @IsEnum(AuditStatus)
  audit_status?: AuditStatus;

  @ApiPropertyOptional({ enum: ContractRiskLevel })
  @IsOptional()
  @IsEnum(ContractRiskLevel)
  risk_level?: ContractRiskLevel;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation_url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explorer_url?: string;
}
