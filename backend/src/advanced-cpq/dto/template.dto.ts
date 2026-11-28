import { IsString, IsOptional, IsEnum, IsBoolean, IsUUID, IsArray, ValidateNested, IsDate, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { TemplateCategory } from '../entities/quote-template.entity';

export class CreateTemplateDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TemplateCategory)
  category?: TemplateCategory;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsObject()
  templateData: {
    header?: Record<string, any>;
    footer?: Record<string, any>;
    termsAndConditions?: string;
    defaultLineItems?: Array<{
      productId?: string;
      productName: string;
      description?: string;
      quantity: number;
      unitPrice: number;
      discountPercentage?: number;
      taxRate?: number;
    }>;
    pricingRules?: string[];
    approvalWorkflow?: string;
    branding?: {
      logoUrl?: string;
      primaryColor?: string;
      fontFamily?: string;
    };
  };

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  validFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  validUntil?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableRegions?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableCustomerSegments?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableProductCategories?: string[];
}

export class UpdateTemplateDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TemplateCategory)
  category?: TemplateCategory;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  templateData?: {
    header?: Record<string, any>;
    footer?: Record<string, any>;
    termsAndConditions?: string;
    defaultLineItems?: Array<{
      productId?: string;
      productName: string;
      description?: string;
      quantity: number;
      unitPrice: number;
      discountPercentage?: number;
      taxRate?: number;
    }>;
    pricingRules?: string[];
    approvalWorkflow?: string;
    branding?: {
      logoUrl?: string;
      primaryColor?: string;
      fontFamily?: string;
    };
  };

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  validFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  validUntil?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableRegions?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableCustomerSegments?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableProductCategories?: string[];
}

function IsObject() {
  return (target: any, propertyKey: string) => {
    // Custom validation would go here
  };
}