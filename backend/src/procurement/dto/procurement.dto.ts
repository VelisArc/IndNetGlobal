import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreatePurchaseOrderDto {
  @IsUUID()
  supplier_org_id: string;

  @IsString()
  @IsNotEmpty()
  po_number: string;

  total_amount: number;

  @IsString()
  currency: string;

  @IsOptional()
  @IsString()
  expected_delivery?: string;

  @IsOptional()
  items?: unknown[];
}

export class UpdatePurchaseOrderDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  expected_delivery?: string;
}

export class CreateApprovalDto {
  @IsString()
  entity_type: string;

  @IsString()
  entity_id: string;

  @IsString()
  requested_by: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  priority?: number;
}

export class UpdateApprovalDto {
  @IsOptional()
  @IsString()
  approved_by?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
