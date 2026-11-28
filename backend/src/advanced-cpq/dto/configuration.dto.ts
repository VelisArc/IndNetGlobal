import { IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsBoolean, ValidateNested, IsArray, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ConfigurationStatus, ConfigurationType } from '../entities/product-configuration.entity';

export class CreateConfigurationDto {
  @IsUUID()
  productId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ConfigurationType)
  type?: ConfigurationType;

  @IsOptional()
  @IsEnum(ConfigurationStatus)
  status?: ConfigurationStatus;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsNumber()
  @Min(0)
  basePrice: number;

  @IsNumber()
  @Min(0)
  baseCost: number;

  @IsObject()
  configurationSchema: {
    attributes: Array<{
      id: string;
      name: string;
      label: string;
      type: 'select' | 'multi_select' | 'text' | 'number' | 'boolean' | 'date' | 'color' | 'file';
      required: boolean;
      defaultValue?: any;
      options?: Array<{ value: string; label: string; priceAdjustment?: number; costAdjustment?: number; imageUrl?: string }>;
      validation?: {
        min?: number;
        max?: number;
        pattern?: string;
        dependsOn?: Array<{ attributeId: string; value: any }>;
      };
      displayOrder: number;
      group?: string;
      helpText?: string;
    }>;
    groups?: Array<{ id: string; name: string; label: string; displayOrder: number; collapsible?: boolean }>;
  };

  @IsObject()
  pricingModel: {
    type: 'fixed' | 'attribute_based' | 'formula' | 'lookup_table';
    basePriceAdjustment: number;
    attributeRules?: Array<{
      attributeId: string;
      condition: string;
      priceAdjustment: number;
      priceAdjustmentType: 'absolute' | 'percentage';
    }>;
    formula?: string;
    lookupTable?: Array<{
      conditions: Record<string, any>;
      price: number;
    }>;
  };

  @IsOptional()
  @IsObject()
  costModel?: {
    type: 'fixed' | 'attribute_based' | 'formula';
    baseCostAdjustment: number;
    attributeRules?: Array<{
      attributeId: string;
      condition: string;
      costAdjustment: number;
      costAdjustmentType: 'absolute' | 'percentage';
    }>;
    formula?: string;
  };

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfigurationRuleDto)
  compatibilityRules?: ConfigurationRuleDto[];

  @IsOptional()
  defaultValues?: Record<string, any>;

  @IsOptional()
  @IsObject()
  uiConfig?: {
    layout: 'accordion' | 'tabs' | 'wizard' | 'single_page';
    theme?: string;
    showPriceImpact?: boolean;
    show3DViewer?: boolean;
    viewerConfig?: Record<string, any>;
  };

  @IsOptional()
  @IsUUID()
  parentConfigurationId?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveUntil?: Date;
}

export class ConfigurationRuleDto {
  @IsString()
  type: 'require' | 'exclude' | 'limit' | 'recommend';

  @IsString()
  sourceAttribute: string;

  @IsArray()
  @IsString({ each: true })
  sourceValues: string[];

  @IsString()
  targetAttribute: string;

  @IsArray()
  @IsString({ each: true })
  targetValues: string[];

  @IsOptional()
  @IsString()
  message?: string;

  @IsEnum(['error', 'warning', 'info'])
  severity: 'error' | 'warning' | 'info';
}

export class UpdateConfigurationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ConfigurationType)
  type?: ConfigurationType;

  @IsOptional()
  @IsEnum(ConfigurationStatus)
  status?: ConfigurationStatus;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  basePrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  baseCost?: number;

  @IsOptional()
  @IsObject()
  configurationSchema?: {
    attributes: Array<{
      id: string;
      name: string;
      label: string;
      type: 'select' | 'multi_select' | 'text' | 'number' | 'boolean' | 'date' | 'color' | 'file';
      required: boolean;
      defaultValue?: any;
      options?: Array<{ value: string; label: string; priceAdjustment?: number; costAdjustment?: number; imageUrl?: string }>;
      validation?: {
        min?: number;
        max?: number;
        pattern?: string;
        dependsOn?: Array<{ attributeId: string; value: any }>;
      };
      displayOrder: number;
      group?: string;
      helpText?: string;
    }>;
    groups?: Array<{ id: string; name: string; label: string; displayOrder: number; collapsible?: boolean }>;
  };

  @IsOptional()
  @IsObject()
  pricingModel?: {
    type: 'fixed' | 'attribute_based' | 'formula' | 'lookup_table';
    basePriceAdjustment: number;
    attributeRules?: Array<{
      attributeId: string;
      condition: string;
      priceAdjustment: number;
      priceAdjustmentType: 'absolute' | 'percentage';
    }>;
    formula?: string;
    lookupTable?: Array<{
      conditions: Record<string, any>;
      price: number;
    }>;
  };

  @IsOptional()
  @IsObject()
  costModel?: {
    type: 'fixed' | 'attribute_based' | 'formula';
    baseCostAdjustment: number;
    attributeRules?: Array<{
      attributeId: string;
      condition: string;
      costAdjustment: number;
      costAdjustmentType: 'absolute' | 'percentage';
    }>;
    formula?: string;
  };

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfigurationRuleDto)
  compatibilityRules?: ConfigurationRuleDto[];

  @IsOptional()
  defaultValues?: Record<string, any>;

  @IsOptional()
  @IsObject()
  uiConfig?: {
    layout: 'accordion' | 'tabs' | 'wizard' | 'single_page';
    theme?: string;
    showPriceImpact?: boolean;
    show3DViewer?: boolean;
    viewerConfig?: Record<string, any>;
  };

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveUntil?: Date;
}

export class ConfigureProductDto {
  @IsUUID()
  productId: string;

  @IsObject()
  selectedAttributes: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(1)
  quantity?: number;

  @IsOptional()
  @IsNumber()
  targetPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  targetMargin?: number;
}

export class ValidateConfigurationDto {
  @IsObject()
  selectedAttributes: Record<string, any>;
}

export class OptimizeConfigurationDto {
  @IsObject()
  objectives: {
    targetPrice?: number;
    targetMargin?: number;
    targetCost?: number;
    prioritizeAttributes?: string[];
  };

  @IsObject()
  currentAttributes: Record<string, any>;
}

function IsObject() {
  return (target: any, propertyKey: string) => {
    // Custom validation would go here
  };
}

function IsDate() {
  return (target: any, propertyKey: string) => {
    // Custom validation would go here
  };
}