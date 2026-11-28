import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
  IsArray,
  ValidateNested,
  IsObject,
  Min,
  Max,
  IsNumber,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AmendmentStatus } from '../entities/contract-amendment.entity';

export class ContractChangeDto {
  @ApiProperty()
  @IsString()
  path: string;

  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty()
  oldValue: any;

  @ApiProperty()
  newValue: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateContractAmendmentDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContractChangeDto)
  changes: ContractChangeDto[];

  @ApiProperty()
  @IsString()
  reason: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  effectiveDate: Date;
}

export class UpdateContractAmendmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: AmendmentStatus })
  @IsOptional()
  @IsEnum(AmendmentStatus)
  status?: AmendmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContractChangeDto)
  changes?: ContractChangeDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveDate?: Date;
}

export class ContractAmendmentQueryDto {
  @ApiPropertyOptional({ enum: AmendmentStatus })
  @IsOptional()
  @IsEnum(AmendmentStatus)
  status?: AmendmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}