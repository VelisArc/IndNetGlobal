import { ApiProperty } from '@nestjs/swagger';
import {
  BillingPlanType,
  BillingPlanStatus,
  BillingInterval,
} from '../entities';

export class PlanResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: BillingPlanType })
  plan_type: BillingPlanType;

  @ApiProperty({ enum: BillingPlanStatus })
  status: BillingPlanStatus;

  @ApiProperty({ enum: BillingInterval })
  billing_interval: BillingInterval;

  @ApiProperty()
  base_price: number;

  @ApiProperty()
  setup_fee: number;

  @ApiProperty()
  trial_price: number;

  @ApiProperty()
  trial_period_days: number;

  @ApiProperty({ type: 'array' })
  tiers: any[];

  @ApiProperty({ type: [String] })
  features: string[];

  @ApiProperty()
  overage_rules: any;

  @ApiProperty()
  discount_rules: any;

  @ApiProperty({ type: 'array' })
  tax_config: any[];

  @ApiProperty({ type: [String] })
  supported_currencies: string[];

  @ApiProperty()
  is_enabled: boolean;

  @ApiProperty()
  subscriber_count: number;

  @ApiProperty()
  total_revenue: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
