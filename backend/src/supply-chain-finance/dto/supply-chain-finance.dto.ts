import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsDate,
  IsObject,
  Min,
  Length,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ProgramStatus, ProgramType, FundingModel } from '../entities/supply-chain-finance.entity';
import { OfferStatus } from '../entities/discount-offer.entity';

export class CreateProgramDto {
  @IsUUID()
  organizationId: string;

  @IsString()
  @Length(1, 200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ProgramType)
  type: ProgramType;

  @IsOptional()
  @IsEnum(ProgramStatus)
  status?: ProgramStatus;

  @IsOptional()
  @IsEnum(FundingModel)
  fundingModel?: FundingModel;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsObject()
  discountConfig?: any;

  @IsOptional()
  @IsObject()
  eligibility?: any;

  @IsOptional()
  @IsObject()
  funding?: any;

  @IsOptional()
  @IsObject()
  rules?: any;
}

export class GenerateOffersDto {
  @IsUUID()
  organizationId: string;

  @IsUUID()
  programId: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxOffers?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minInvoiceAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxInvoiceAmount?: number;

  @IsOptional()
  @IsString()
  supplierId?: string;
}

export class AcceptOfferDto {
  @IsUUID()
  organizationId: string;

  @IsOptional()
  @IsString()
  comments?: string;
}

export class ProgramQueryDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(ProgramStatus)
  status?: ProgramStatus;

  @IsOptional()
  @IsEnum(ProgramType)
  type?: ProgramType;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  pageSize?: number = 20;
}

export class OfferQueryDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsEnum(OfferStatus)
  status?: OfferStatus;

  @IsOptional()
  @IsString()
  supplierId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  pageSize?: number = 20;
}