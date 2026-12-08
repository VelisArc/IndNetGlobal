import {
  IsArray,
  IsBoolean,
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
  CUSTOMER_SEGMENTS,
  CUSTOMER_STATUSES,
  CUSTOMER_HEALTH,
} from '../entities/customer.entity';
import type {
  CustomerSegment,
  CustomerStatus,
  CustomerHealth,
} from '../entities/customer.entity';

export class CreateCustomerInteractionDto {
  @IsString()
  @IsNotEmpty()
  interaction_type: string;

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  summary?: string;

  @IsDateString()
  @IsOptional()
  interaction_date?: string;

  @IsString()
  @IsOptional()
  outcome?: string;

  @IsString()
  @IsOptional()
  conducted_by?: string;

  @IsString()
  @IsOptional()
  attendees?: string;

  @IsString()
  @IsOptional()
  action_items?: string;

  @IsDateString()
  @IsOptional()
  follow_up_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateCustomerHealthSnapshotDto {
  @IsDateString()
  @IsOptional()
  snapshot_date?: string;

  @IsInt()
  @Min(0)
  @Max(100)
  @IsOptional()
  health_value?: number;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  factors?: string;

  @IsString()
  @IsOptional()
  recommendations?: string;

  @IsBoolean()
  @IsOptional()
  is_alert?: boolean;

  @IsString()
  @IsOptional()
  alert_message?: string;

  @IsString()
  @IsOptional()
  generated_by?: string;
}

export class CreateCustomerSuccessPlanDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsDateString()
  @IsOptional()
  start_date?: string;

  @IsDateString()
  @IsOptional()
  target_date?: string;

  @IsInt()
  @Min(0)
  @Max(100)
  @IsOptional()
  progress_percent?: number;

  @IsString()
  @IsOptional()
  objectives?: string;

  @IsString()
  @IsOptional()
  success_criteria?: string;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateCustomerChurnDto {
  @IsString()
  @IsNotEmpty()
  reason: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  risk_level?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsDateString()
  @IsOptional()
  identified_date?: string;

  @IsDateString()
  @IsOptional()
  target_retention_date?: string;

  @IsString()
  @IsOptional()
  retention_plan?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  estimated_loss?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  recovered_value?: number;

  @IsString()
  @IsOptional()
  root_cause?: string;

  @IsString()
  @IsOptional()
  corrective_action?: string;

  @IsString()
  @IsOptional()
  lessons_learned?: string;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateCustomerDto {
  @IsString()
  @IsNotEmpty()
  company_name: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  segment?: CustomerSegment;

  @IsString()
  @IsOptional()
  status?: CustomerStatus;

  @IsString()
  @IsOptional()
  health_score?: CustomerHealth;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  owner_email?: string;

  @IsString()
  @IsOptional()
  primary_contact_email?: string;

  @IsString()
  @IsOptional()
  primary_contact_phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  industry?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  annual_revenue?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  lifetime_value?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  monthly_recurring_revenue?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  contract_value?: number;

  @IsDateString()
  @IsOptional()
  contract_start_date?: string;

  @IsDateString()
  @IsOptional()
  contract_end_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsBoolean()
  @IsOptional()
  is_key_account?: boolean;

  @IsArray()
  @IsOptional()
  @Type(() => CreateCustomerInteractionDto)
  interactions?: CreateCustomerInteractionDto[];

  @IsArray()
  @IsOptional()
  @Type(() => CreateCustomerHealthSnapshotDto)
  health_snapshots?: CreateCustomerHealthSnapshotDto[];

  @IsArray()
  @IsOptional()
  @Type(() => CreateCustomerSuccessPlanDto)
  success_plans?: CreateCustomerSuccessPlanDto[];

  @IsArray()
  @IsOptional()
  @Type(() => CreateCustomerChurnDto)
  churn_cases?: CreateCustomerChurnDto[];
}

export class UpdateCustomerDto {
  @IsString()
  @IsOptional()
  company_name?: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  segment?: CustomerSegment;

  @IsString()
  @IsOptional()
  status?: CustomerStatus;

  @IsString()
  @IsOptional()
  health_score?: CustomerHealth;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  owner_email?: string;

  @IsString()
  @IsOptional()
  primary_contact_email?: string;

  @IsString()
  @IsOptional()
  primary_contact_phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  industry?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  annual_revenue?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  lifetime_value?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  monthly_recurring_revenue?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  contract_value?: number;

  @IsDateString()
  @IsOptional()
  contract_start_date?: string;

  @IsDateString()
  @IsOptional()
  contract_end_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsBoolean()
  @IsOptional()
  is_key_account?: boolean;
}

export class CustomerQueryDto {
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;

  @IsString()
  @IsOptional()
  sort_by?: string;

  @IsString()
  @IsOptional()
  sort_order?: 'ASC' | 'DESC';

  @IsString()
  @IsOptional()
  q?: string;

  @IsIn(CUSTOMER_STATUSES, { each: true })
  @IsArray()
  @IsOptional()
  status?: CustomerStatus[];

  @IsIn(CUSTOMER_SEGMENTS, { each: true })
  @IsArray()
  @IsOptional()
  segment?: CustomerSegment[];

  @IsIn(CUSTOMER_HEALTH, { each: true })
  @IsArray()
  @IsOptional()
  health_score?: CustomerHealth[];
}
