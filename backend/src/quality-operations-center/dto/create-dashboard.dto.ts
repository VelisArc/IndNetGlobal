import { IsString, IsNotEmpty, IsOptional, IsObject, IsArray, IsBoolean, MaxLength } from 'class-validator';

export class CreateDashboardDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsObject()
  layout_config?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  filters?: unknown[];
}