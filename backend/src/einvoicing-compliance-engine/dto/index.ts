import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsEnum,
  IsUUID,
  IsDecimal,
  IsDateString,
  IsInt,
  Min,
  Max,
  ValidateNested,
  IsBoolean,
  Type,
} from 'class-validator';
import { Type as TransformType } from 'class-transformer';
import {
  InvoiceType,
  InvoiceFormat,
  ComplianceStatus,
  TransmissionStatus,
  ValidationLevel,
} from '../entities';

export class CreateEinvoiceDocumentDto {
  @IsString()
  invoiceNumber: string;

  @IsEnum(InvoiceType)
  invoiceType: InvoiceType;

  @IsEnum(InvoiceFormat)
  invoiceFormat: InvoiceFormat;

  @IsDateString()
  invoiceDate: Date;

  @IsOptional()
  @IsDateString()
  dueDate?: Date;

  @IsOptional()
  @IsString()
  purchaseOrderNumber?: string;

  @IsOptional()
  @IsString()
  salesOrderNumber?: string;

  @IsObject()
  supplier: Record<string, any>;

  @IsObject()
  customer: Record<string, any>;

  @IsArray()
  @ValidateNested({ each: true })
  @TransformType(() => Object)
  items: Record<string, any>[];

  @Type(() => Number)
  @IsDecimal()
  subtotal: number;

  @Type(() => Number)
  @IsDecimal()
  @IsOptional()
  taxAmount?: number;

  @Type(() => Number)
  @IsDecimal()
  totalAmount: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  pan?: string;

  @IsOptional()
  @IsString()
  hsnCode?: string;

  @IsOptional()
  @IsString()
  sacCode?: string;

  @IsOptional()
  @IsObject()
  taxBreakdown?: Record<string, any>;

  @IsOptional()
  @IsString()
  placeOfSupply?: string;

  @IsOptional()
  @IsObject()
  complianceMetadata?: Record<string, any>;
}

export class UpdateEinvoiceDocumentDto {
  @IsOptional()
  @IsString()
  invoiceNumber?: string;

  @IsOptional()
  @IsEnum(InvoiceType)
  invoiceType?: InvoiceType;

  @IsOptional()
  @IsEnum(InvoiceFormat)
  invoiceFormat?: InvoiceFormat;

  @IsOptional()
  @IsDateString()
  invoiceDate?: Date;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  pan?: string;

  @IsOptional()
  @IsString()
  placeOfSupply?: string;

  @IsOptional()
  @IsObject()
  complianceMetadata?: Record<string, any>;
}

export class EinvoiceDocumentResponseDto {
  id: string;
  organizationId: string;
  invoiceId: string;
  einvoiceId: string;
  invoiceNumber: string;
  invoiceType: InvoiceType;
  invoiceFormat: InvoiceFormat;
  complianceStatus: ComplianceStatus;
  invoiceDate: Date;
  dueDate?: Date;
  totalAmount: number;
  currency: string;
  gstin?: string;
  irn?: string;
  ackNumber?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class ListEinvoiceDocumentsDto {
  @IsOptional()
  @IsString()
  complianceStatus?: ComplianceStatus;

  @IsOptional()
  @IsString()
  invoiceType?: InvoiceType;

  @IsOptional()
  @IsString()
  invoiceFormat?: InvoiceFormat;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class ValidateEinvoiceDto {
  @IsUUID()
  documentId: string;

  @IsOptional()
  @IsEnum(ValidationLevel)
  validationLevel?: ValidationLevel;

  @IsOptional()
  @IsBoolean()
  autoCorrect?: boolean;
}

export class ValidationResultDto {
  id: string;
  documentId: string;
  ruleId: string;
  ruleName: string;
  isValid: boolean;
  errorCode?: string;
  errorMessage?: string;
  createdAt: Date;
}

export class TransmitEinvoiceDto {
  @IsUUID()
  documentId: string;

  @IsString()
  channel: string;

  @IsOptional()
  @IsString()
  endpoint?: string;
}

export class TransmissionDto {
  id: string;
  documentId: string;
  transmissionId: string;
  channel: string;
  irn?: string;
  ackNumber?: string;
  qrCode?: string;
  status: string;
  createdAt: Date;
}

export class ComplianceRuleDto {
  id: string;
  organizationId: string;
  ruleId: string;
  name: string;
  description: string;
  ruleType: string;
  status: string;
  isMandatory: boolean;
  priority: number;
  createdAt: Date;
  updatedAt: Date;
}

export class CreateComplianceRuleDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsString()
  ruleType: string;

  @IsObject()
  ruleDefinition: Record<string, any>;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  errorMessage?: Record<string, any>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;

  @IsOptional()
  @IsString()
  applicableFormats?: string;

  @IsOptional()
  @IsString()
  applicableInvoiceTypes?: string;
}

export class EinvoiceComplianceStatsDto {
  totalDocuments: number;
  draftDocuments: number;
  pendingValidation: number;
  validDocuments: number;
  invalidDocuments: number;
  warningDocuments: number;
  transmittedDocuments: number;
  acknowledgedDocuments: number;
  rejectedDocuments: number;
  errorDocuments: number;
  totalIrnGenerated: number;
  totalAckGenerated: number;
  documentsByType: Record<InvoiceType, number>;
  documentsByFormat: Record<InvoiceFormat, number>;
  complianceStatusDistribution: Record<ComplianceStatus, number>;
  recentDocuments: EinvoiceDocumentResponseDto[];
}
