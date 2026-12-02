import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsUUID,
  IsDateString,
  ValidateNested,
  IsArray,
  Min,
  Max,
  IsBoolean,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SpendAnalysisRequestDto {
  @ApiPropertyOptional({ description: 'Period (YYYY-MM, YYYY-QN, YYYY)' })
  @IsOptional()
  @IsString()
  period?: string;

  @ApiPropertyOptional({ description: 'Category ID filter' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Supplier ID filter' })
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional({ description: 'Business Unit ID filter' })
  @IsOptional()
  @IsUUID()
  businessUnitId?: string;

  @ApiPropertyOptional({ description: 'Region ID filter' })
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional({ description: 'Currency filter' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'Dimensions to group by', type: [String], enum: ['category', 'supplier', 'businessUnit', 'region', 'month'] })
  @IsOptional()
  @IsArray()
  @IsEnum(['category', 'supplier', 'businessUnit', 'region', 'month'], { each: true })
  groupBy?: ('category' | 'supplier' | 'businessUnit' | 'region' | 'month')[];
}

export class CategoryStrategyRequestDto {
  @ApiProperty({ description: 'Category ID' })
  @IsUUID()
  categoryId: string;

  @ApiProperty({ description: 'Category name' })
  @IsString()
  categoryName: string;

  @ApiPropertyOptional({ description: 'Parent category ID' })
  @IsOptional()
  @IsUUID()
  parentCategoryId?: string;

  @ApiPropertyOptional({ description: 'Strategy configuration' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => Object)
  strategy?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Targets configuration' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => Object)
  targets?: Record<string, any>;
}

export class SavingsInitiativeRequestDto {
  @ApiPropertyOptional({ description: 'Category ID' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiProperty({ description: 'Savings type', enum: ['price_reduction', 'volume_consolidation', 'spec_optimization', 'payment_terms', 'demand_management', 'supplier_rationalization', 'contract_restructuring', 'maverick_control', 'currency', 'other'] })
  @IsEnum(['price_reduction', 'volume_consolidation', 'spec_optimization', 'payment_terms', 'demand_management', 'supplier_rationalization', 'contract_restructuring', 'maverick_control', 'currency', 'other'])
  savingsType: 'price_reduction' | 'volume_consolidation' | 'spec_optimization' | 'payment_terms' | 'demand_management' | 'supplier_rationalization' | 'contract_restructuring' | 'maverick_control' | 'currency' | 'other';

  @ApiProperty({ description: 'Title of the initiative' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ description: 'Description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Baseline spend amount' })
  @IsNumber()
  @Min(0)
  baselineSpend: number;

  @ApiProperty({ description: 'Target savings amount' })
  @IsNumber()
  @Min(0)
  targetSavings: number;

  @ApiProperty({ description: 'Fiscal year (e.g., FY2024)' })
  @IsString()
  fiscalYear: string;

  @ApiProperty({ description: 'Quarter', enum: ['Q1', 'Q2', 'Q3', 'Q4', 'FY'] })
  @IsEnum(['Q1', 'Q2', 'Q3', 'Q4', 'FY'])
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'FY';

  @ApiPropertyOptional({ description: 'Owner user ID' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class SavingsUpdateRequestDto {
  @ApiPropertyOptional({ description: 'New status', enum: ['identified', 'analyzing', 'validated', 'approved', 'implementing', 'implemented', 'realized', 'rejected', 'deferred'] })
  @IsOptional()
  @IsEnum(['identified', 'analyzing', 'validated', 'approved', 'implementing', 'implemented', 'realized', 'rejected', 'deferred'])
  status?: 'identified' | 'analyzing' | 'validated' | 'approved' | 'implementing' | 'implemented' | 'realized' | 'rejected' | 'deferred';

  @ApiPropertyOptional({ description: 'Validated savings amount' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  validatedSavings?: number;

  @ApiPropertyOptional({ description: 'Approved savings amount' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  approvedSavings?: number;

  @ApiPropertyOptional({ description: 'Implemented savings amount' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  implementedSavings?: number;

  @ApiPropertyOptional({ description: 'Realized savings amount' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  realizedSavings?: number;

  @ApiPropertyOptional({ description: 'Monthly actuals (YYYY-MM -> amount)' })
  @IsOptional()
  @IsObject()
  monthlyActuals?: Record<string, number>;
}

export class MaverickDetectionConfigDto {
  @ApiProperty({ description: 'Detection rules', type: [Object] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MaverickRuleDto)
  rules: MaverickRuleDto[];

  @ApiPropertyOptional({ description: 'Auto-create tasks for detections' })
  @IsOptional()
  @IsBoolean()
  autoCreateTasks?: boolean;

  @ApiPropertyOptional({ description: 'Notification channels', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationChannels?: string[];
}

export class MaverickRuleDto {
  @ApiProperty({ description: 'Rule ID' })
  @IsString()
  id: string;

  @ApiProperty({ description: 'Rule name' })
  @IsString()
  name: string;

  @ApiProperty({ description: 'Detection type', enum: ['no_contract', 'off_contract', 'unauthorized_supplier', 'price_variance', 'quantity_variance', 'unapproved_category', 'split_po', 'after_hours'] })
  @IsEnum(['no_contract', 'off_contract', 'unauthorized_supplier', 'price_variance', 'quantity_variance', 'unapproved_category', 'split_po', 'after_hours'])
  type: 'no_contract' | 'off_contract' | 'unauthorized_supplier' | 'price_variance' | 'quantity_variance' | 'unapproved_category' | 'split_po' | 'after_hours';

  @ApiProperty({ description: 'Whether rule is enabled' })
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional({ description: 'Threshold value' })
  @IsOptional()
  @IsNumber()
  threshold?: number;

  @ApiPropertyOptional({ description: 'Additional conditions' })
  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;
}

export class CategoryCreateDto {
  @ApiProperty({ description: 'Category code' })
  @IsString()
  code: string;

  @ApiProperty({ description: 'Category name' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: 'Description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Parent category ID' })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiPropertyOptional({ description: 'UNSPSC code' })
  @IsOptional()
  @IsString()
  unspscCode?: string;

  @ApiPropertyOptional({ description: 'Category manager user ID' })
  @IsOptional()
  @IsUUID()
  categoryManagerId?: string;
}

export class SpendCubeResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  period: string;

  @ApiProperty()
  category_id: string;

  @ApiProperty()
  category_name: string;

  @ApiProperty()
  supplier_id: string;

  @ApiProperty()
  supplier_name: string;

  @ApiProperty()
  business_unit_id: string;

  @ApiProperty()
  business_unit_name: string;

  @ApiProperty()
  region_id: string;

  @ApiProperty()
  region_name: string;

  @ApiProperty()
  spend_amount: number;

  @ApiProperty()
  po_count: number;

  @ApiProperty()
  invoice_count: number;

  @ApiProperty()
  contract_coverage_pct: number;

  @ApiProperty()
  maverick_spend_pct: number;
}

export class SpendAnalysisResponseDto {
  @ApiProperty()
  totals: {
    spend: number;
    poCount: number;
    invoiceCount: number;
    avgContractCoverage: number;
    avgMaverickPct: number;
  };

  @ApiProperty()
  byCategory?: any[];

  @ApiProperty()
  bySupplier?: any[];

  @ApiProperty()
  byBusinessUnit?: any[];

  @ApiProperty()
  byRegion?: any[];

  @ApiProperty()
  byMonth?: any[];
}

export class CategoryStrategyResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  category_id: string;

  @ApiProperty()
  category_name: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  strategy_type: string;

  @ApiProperty()
  kraljic_position: any;

  @ApiProperty()
  annual_spend: number;

  @ApiProperty()
  supplier_count: number;

  @ApiProperty()
  contract_coverage: number;

  @ApiProperty()
  maverick_spend_pct: number;

  @ApiProperty()
  strategy: any;

  @ApiProperty()
  targets: any;

  @ApiProperty()
  kpis: any;

  @ApiProperty()
  created_at: Date;
}

export class SavingsTrackingResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  initiative_id: string;

  @ApiProperty()
  category_id: string;

  @ApiProperty()
  fiscal_year: string;

  @ApiProperty()
  quarter: string;

  @ApiProperty()
  savings_type: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  baseline_spend: number;

  @ApiProperty()
  target_savings: number;

  @ApiProperty()
  validated_savings: number;

  @ApiProperty()
  approved_savings: number;

  @ApiProperty()
  implemented_savings: number;

  @ApiProperty()
  realized_savings: number;

  @ApiProperty()
  status: string;

  @ApiProperty()
  tracking: any;

  @ApiProperty()
  created_at: Date;
}

export class SavingsPipelineResponseDto {
  @ApiProperty()
  identified: number;

  @ApiProperty()
  validated: number;

  @ApiProperty()
  approved: number;

  @ApiProperty()
  implementing: number;

  @ApiProperty()
  realized: number;

  @ApiProperty()
  total_target: number;

  @ApiProperty()
  by_type: Record<string, number>;

  @ApiProperty()
  by_status: Record<string, number>;

  @ApiProperty()
  by_category: Record<string, number>;
}

export class MaverickSpendResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  po_id: string;

  @ApiProperty()
  supplier_id: string;

  @ApiProperty()
  supplier_name: string;

  @ApiProperty()
  category_id: string;

  @ApiProperty()
  spend_amount: number;

  @ApiProperty()
  detection_type: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  detection_details: any;

  @ApiProperty()
  detected_at: Date;
}

export class MaverickSpendReportResponseDto {
  @ApiProperty()
  total_detections: number;

  @ApiProperty()
  total_maverick_spend: number;

  @ApiProperty()
  by_type: Record<string, number>;

  @ApiProperty()
  by_status: Record<string, number>;

  @ApiProperty()
  by_supplier: Record<string, number>;

  @ApiProperty()
  by_category: Record<string, number>;

  @ApiProperty()
  open_investigations: number;

  @ApiProperty()
  resolved_this_month: number;
}

export class SpendForecastResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  forecast_period: string;

  @ApiProperty()
  forecast_type: string;

  @ApiProperty()
  predicted_spend: number;

  @ApiProperty()
  confidence_interval_lower: number;

  @ApiProperty()
  confidence_interval_upper: number;

  @ApiProperty()
  confidence_score: number;

  @ApiProperty()
  model_version: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  created_at: Date;
}

export class ConcentrationAnalysisResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  analysis_date: Date;

  @ApiProperty()
  overall_metrics: {
    total_suppliers: number;
    total_spend: number;
    top_1_supplier_pct: number;
    top_5_supplier_pct: number;
    top_10_supplier_pct: number;
    top_20_supplier_pct: number;
    hhi_index: number;
    gini_coefficient: number;
    concentration_risk: string;
  };

  @ApiProperty()
  by_category: Record<string, any>;

  @ApiProperty()
  critical_dependencies: any[];

  @ApiProperty()
  diversification_opportunities: any[];
}

export class CategoryTaxonomyResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  parent_id: string;

  @ApiProperty()
  level: number;

  @ApiProperty()
  is_active: boolean;

  @ApiProperty()
  is_leaf: boolean;

  @ApiProperty()
  attributes: any;

  @ApiProperty()
  categoryManager: any;
}

export * from './spend-analytics.dto';