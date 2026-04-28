import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateBomItemDto {
  @IsString()
  @IsNotEmpty()
  project_name: string;

  @IsString()
  @IsNotEmpty()
  component_name: string;

  @IsString()
  @IsNotEmpty()
  component_category: string;

  @IsInt()
  @Min(1)
  quantity: number;

  estimated_cost: number;

  @IsString()
  @IsNotEmpty()
  primary_supplier: string;

  @IsOptional()
  @IsString()
  backup_supplier?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  lead_time_days?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  moq?: number;

  @IsOptional()
  @IsString()
  status?: string;
}

export class UpdateBomItemDto {
  @IsOptional()
  @IsString()
  primary_supplier?: string;

  @IsOptional()
  @IsString()
  backup_supplier?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  estimated_cost?: number;
}
