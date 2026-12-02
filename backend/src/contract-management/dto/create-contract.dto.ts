import {
  IsArray,
  IsBoolean,
  IsCurrency,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
} from '../entities/contract.entity';
import type {
  ContractStatus,
  ContractType,
} from '../entities/contract.entity';

export class CreateContractClauseDto {
  @IsString()
  @IsNotEmpty()
  clause_type: string;

  @IsString()
  @IsNotEmpty()
  clause_title: string;

  @IsString()
  clause_text: string;

  @IsBoolean()
  @IsOptional()
  is_required?: boolean;

  @IsString()
  @IsOptional()
  risk_level?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  order_index?: number;

  @IsString()
  @IsOptional()
  fallback_position?: string;

  @IsString()
  @IsOptional()
  negotiation_notes?: string;
}

export class CreateContractPartyDto {
  @IsString()
  @IsNotEmpty()
  party_name: string;

  @IsString()
  party_type: string;

  @IsString()
  @IsOptional()
  role?: string;

  @IsString()
  @IsOptional()
  contact_email?: string;

  @IsString()
  @IsOptional()
  contact_phone?: string;

  @IsString()
  @IsOptional()
  address?: string;
}

export class CreateContractMilestoneDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  owner?: string;
}

export class CreateContractObligationDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  priority?: string;
}

export class CreateContractDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsIn(CONTRACT_TYPES, { message: 'Invalid contract type' })
  @IsOptional()
  type?: ContractType;

  @IsIn(CONTRACT_STATUSES, { message: 'Invalid status' })
  @IsOptional()
  status?: ContractStatus;

  @IsString()
  @IsOptional()
  party_name?: string;

  @IsString()
  @IsOptional()
  party_type?: string;

  @IsDateString()
  @IsOptional()
  effective_date?: string;

  @IsDateString()
  @IsOptional()
  expiry_date?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  value?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  renewal_terms?: string;

  @IsBoolean()
  @IsOptional()
  auto_renew?: boolean;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  notice_period_days?: number;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  renewal_alert_days?: number;

  @IsString()
  @IsOptional()
  terms_and_conditions?: string;

  @IsString()
  @IsOptional()
  internal_notes?: string;

  @IsArray()
  @IsOptional()
  @Type(() => CreateContractClauseDto)
  clauses?: CreateContractClauseDto[];

  @IsArray()
  @IsOptional()
  @Type(() => CreateContractPartyDto)
  parties?: CreateContractPartyDto[];

  @IsArray()
  @IsOptional()
  @Type(() => CreateContractMilestoneDto)
  milestones?: CreateContractMilestoneDto[];

  @IsArray()
  @IsOptional()
  @Type(() => CreateContractObligationDto)
  obligations?: CreateContractObligationDto[];
}

export class UpdateContractDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsIn(CONTRACT_TYPES)
  @IsOptional()
  type?: ContractType;

  @IsIn(CONTRACT_STATUSES)
  @IsOptional()
  status?: ContractStatus;

  @IsString()
  @IsOptional()
  party_name?: string;

  @IsString()
  @IsOptional()
  party_type?: string;

  @IsDateString()
  @IsOptional()
  effective_date?: string;

  @IsDateString()
  @IsOptional()
  expiry_date?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  value?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  renewal_terms?: string;

  @IsBoolean()
  @IsOptional()
  auto_renew?: boolean;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  notice_period_days?: number;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  renewal_alert_days?: number;

  @IsString()
  @IsOptional()
  signed_document_url?: string;

  @IsString()
  @IsOptional()
  signed_by?: string;

  @IsString()
  @IsOptional()
  terms_and_conditions?: string;

  @IsString()
  @IsOptional()
  internal_notes?: string;
}
