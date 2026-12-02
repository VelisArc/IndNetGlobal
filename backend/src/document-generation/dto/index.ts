import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

const TEMPLATE_TYPES = [
  'invoice',
  'purchase_order',
  'contract',
  'certificate',
  'statement',
  'credit_note',
  'packing_list',
  'custom',
];

export class CreateTemplateDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsIn(TEMPLATE_TYPES)
  @IsOptional()
  type?: string;

  @IsString()
  content!: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class UpdateTemplateDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsIn(TEMPLATE_TYPES)
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class TemplateStatusDto {
  @IsIn(['draft', 'active', 'archived'])
  status!: string;
}

export class GenerateDocumentDto {
  @IsUUID()
  template_id!: string;

  @IsString()
  title!: string;

  @IsObject()
  payload!: Record<string, unknown>;

  @IsInt()
  @Min(0)
  @IsOptional()
  sequence?: number;
}

export class VoidDocumentDto {
  @IsString()
  reason!: string;
}

export class PreviewDto {
  @IsString()
  content!: string;

  @IsObject()
  payload!: Record<string, unknown>;
}