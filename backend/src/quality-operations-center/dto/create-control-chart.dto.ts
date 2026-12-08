import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsNumber, MaxLength } from 'class-validator';

export class CreateControlChartDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  sku: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  item_name: string;

  @IsOptional()
  @IsEnum(['x_bar', 'r_chart', 's_chart', 'p_chart', 'np_chart', 'u_chart', 'c_chart', 'i_chart', 'mr_chart', 'custom'])
  chart_type?: 'x_bar' | 'r_chart' | 's_chart' | 'p_chart' | 'np_chart' | 'u_chart' | 'c_chart' | 'i_chart' | 'mr_chart' | 'custom';

  @IsOptional()
  @IsString()
  subgroup_size?: string;

  @IsOptional()
  @IsObject()
  chart_parameters?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsEnum(['active', 'archived', 'inactive'])
  status?: 'active' | 'archived' | 'inactive';
}