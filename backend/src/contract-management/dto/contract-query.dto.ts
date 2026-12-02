import { Transform } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
} from '../entities/contract.entity';
import type {
  ContractStatus,
  ContractType,
} from '../entities/contract.entity';

export class ContractQueryDto {
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number;

  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;

  @IsString()
  @IsOptional()
  sort_by?: string;

  @IsString()
  @IsOptional()
  sort_order?: 'ASC' | 'DESC';

  @IsString()
  @IsOptional()
  q?: string;

  @IsIn(CONTRACT_STATUSES, { each: true })
  @IsArray()
  @IsOptional()
  status?: ContractStatus[];

  @IsIn(CONTRACT_TYPES, { each: true })
  @IsArray()
  @IsOptional()
  type?: ContractType[];

  @IsDateString()
  @IsOptional()
  expiry_from?: string;

  @IsDateString()
  @IsOptional()
  expiry_to?: string;

  @IsString()
  @IsOptional()
  party_name?: string;
}
