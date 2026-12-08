import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  DataDomainType,
  DataDomainStatus,
} from '../entities';

export class CreateDomainDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DataDomainType })
  @IsEnum(DataDomainType)
  domain_type: DataDomainType;

  @ApiPropertyOptional({ enum: DataDomainStatus })
  @IsOptional()
  @IsEnum(DataDomainStatus)
  status?: DataDomainStatus;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  data_products?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  data_contracts?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schema_registry?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  governance_policies?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  owners?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  consumers?: string[];

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  quality_score?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  catalog_url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation_url?: string;
}
