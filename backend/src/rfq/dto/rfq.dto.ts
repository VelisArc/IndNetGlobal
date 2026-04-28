import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreateRfqDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsUUID()
  supplier_org_id?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  product_name?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsInt()
  @Min(1)
  quantity: number;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  deadline?: string;
}

export class UpdateRfqDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  deadline?: string;
}

export class CreateQuoteDto {
  @IsUUID()
  rfq_id: string;

  @IsOptional()
  @IsUUID()
  supplier_org_id?: string;

  @IsInt()
  @Min(1)
  quantity: number;

  @IsString()
  currency: string;

  @IsInt()
  @Min(0)
  lead_time_days: number;

  @IsInt()
  @Min(1)
  moq: number;

  @IsString()
  validity: string;

  @IsString()
  status: string;

  unit_price: number;
  total_price: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateQuoteDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  unit_price?: number;

  @IsOptional()
  total_price?: number;
}
