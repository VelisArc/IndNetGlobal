import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AccountStatus, AccountType, Industry } from '../entities/account.entity';
import { ContactType } from '../entities/contact.entity';
import { LeadRating, LeadSource, LeadStatus } from '../entities/lead.entity';
import { OpportunityStage, OpportunityType } from '../entities/opportunity.entity';

export class CrmListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export class LeadListQueryDto extends CrmListQueryDto {
  @IsOptional() @IsEnum(LeadStatus) status?: LeadStatus;
  @IsOptional() @IsEnum(LeadSource) source?: LeadSource;
  @IsOptional() @IsUUID() assigned_to_id?: string;
}

export class AccountListQueryDto extends CrmListQueryDto {
  @IsOptional() @IsEnum(AccountStatus) status?: AccountStatus;
  @IsOptional() @IsEnum(AccountType) type?: AccountType;
  @IsOptional() @IsEnum(Industry) industry?: Industry;
}

export class ContactListQueryDto extends CrmListQueryDto {
  @IsOptional() @IsUUID() account_id?: string;
  @IsOptional() @IsEnum(ContactType) type?: ContactType;
  @IsOptional()
  @Transform(({ value }) => {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return value;
  })
  @IsBoolean()
  is_active?: boolean;
}

export class OpportunityListQueryDto extends CrmListQueryDto {
  @IsOptional() @IsEnum(OpportunityStage) stage?: OpportunityStage;
  @IsOptional() @IsEnum(OpportunityType) type?: OpportunityType;
  @IsOptional() @IsUUID() account_id?: string;
  @IsOptional() @IsUUID() assigned_to_id?: string;
}

abstract class CrmRecordDto {
  @IsOptional() @IsObject() custom_fields?: Record<string, unknown>;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
}

export class CreateLeadDto extends CrmRecordDto {
  @IsString() @MaxLength(255) first_name: string;
  @IsString() @MaxLength(255) last_name: string;
  @IsOptional() @IsString() @MaxLength(255) company?: string;
  @IsOptional() @IsEmail() @MaxLength(100) email?: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string;
  @IsOptional() @IsString() @MaxLength(100) mobile?: string;
  @IsOptional() @IsString() @MaxLength(100) title?: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsOptional() @IsEnum(LeadSource) source?: LeadSource;
  @IsOptional() @IsString() @MaxLength(255) source_details?: string;
  @IsOptional() @IsEnum(LeadStatus) status?: LeadStatus;
  @IsOptional() @IsEnum(LeadRating) rating?: LeadRating;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) score?: number;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) estimated_value?: number;
  @IsOptional() @Matches(/^[A-Za-z]{3}$/) currency?: string;
  @IsOptional() @IsString() @MaxLength(20000) notes?: string;
  @IsOptional() @IsString() @MaxLength(20000) internal_notes?: string;
  @IsOptional() @IsUUID() assigned_to_id?: string;
}
export class UpdateLeadDto extends PartialType(CreateLeadDto) {}

export class CreateAccountDto extends CrmRecordDto {
  @IsString() @MaxLength(255) name: string;
  @IsOptional() @IsString() @MaxLength(255) legal_name?: string;
  @IsOptional() @IsString() @MaxLength(100) website?: string;
  @IsOptional() @IsEnum(AccountType) type?: AccountType;
  @IsOptional() @IsEnum(AccountStatus) status?: AccountStatus;
  @IsOptional() @IsEnum(Industry) industry?: Industry;
  @IsOptional() @IsString() @MaxLength(100) sub_industry?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) employee_count?: number;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) annual_revenue?: number;
  @IsOptional() @Matches(/^[A-Za-z]{3}$/) currency?: string;
  @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @IsOptional() @IsString() @MaxLength(20000) billing_address?: string;
  @IsOptional() @IsString() @MaxLength(20000) shipping_address?: string;
  @IsOptional() @IsString() @MaxLength(100) phone?: string;
  @IsOptional() @IsString() @MaxLength(100) fax?: string;
  @IsOptional() @IsEmail() @MaxLength(100) email?: string;
  @IsOptional() @IsString() @MaxLength(50) tax_id?: string;
  @IsOptional() @IsUUID() parent_account_id?: string;
  @IsOptional() @IsUUID() owner_id?: string;
}
export class UpdateAccountDto extends PartialType(CreateAccountDto) {}

export class CreateContactDto extends CrmRecordDto {
  @IsString() @MaxLength(255) first_name: string;
  @IsString() @MaxLength(255) last_name: string;
  @IsOptional() @IsString() @MaxLength(100) middle_name?: string;
  @IsOptional() @IsString() @MaxLength(100) title?: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsOptional() @IsEmail() @MaxLength(100) email?: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string;
  @IsOptional() @IsString() @MaxLength(50) mobile?: string;
  @IsOptional() @IsString() @MaxLength(50) fax?: string;
  @IsOptional() @IsString() @MaxLength(255) linkedin_url?: string;
  @IsOptional() @IsString() @MaxLength(20000) address?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(100) state?: string;
  @IsOptional() @IsString() @MaxLength(20) postal_code?: string;
  @IsOptional() @Matches(/^[A-Za-z]{2}$/) country?: string;
  @IsOptional() @IsEnum(ContactType) type?: ContactType;
  @IsOptional() @IsBoolean() is_primary?: boolean;
  @IsOptional() @IsBoolean() is_active?: boolean;
  @IsOptional() @IsBoolean() do_not_call?: boolean;
  @IsOptional() @IsBoolean() do_not_email?: boolean;
  @IsOptional() @IsString() @MaxLength(20000) notes?: string;
  @IsOptional() @IsString() @MaxLength(20000) internal_notes?: string;
  @IsOptional() @IsUUID() account_id?: string;
  @IsOptional() @IsUUID() reports_to_id?: string;
  @IsOptional() @IsUUID() owner_id?: string;
}
export class UpdateContactDto extends PartialType(CreateContactDto) {}

export class CreateOpportunityDto extends CrmRecordDto {
  @IsString() @MaxLength(255) name: string;
  @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @IsOptional() @IsEnum(OpportunityType) type?: OpportunityType;
  @IsOptional() @IsEnum(OpportunityStage) stage?: OpportunityStage;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) amount?: number;
  @IsOptional() @Matches(/^[A-Za-z]{3}$/) currency?: string;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) probability?: number;
  @IsOptional() @IsDateString() close_date?: string;
  @IsOptional() @IsUUID() lead_id?: string;
  @IsOptional() @IsUUID() account_id?: string;
  @IsOptional() @IsString() @MaxLength(255) account_name?: string;
  @IsOptional() @IsUUID() contact_id?: string;
  @IsOptional() @IsString() @MaxLength(255) contact_name?: string;
  @IsOptional() @IsUUID() assigned_to_id?: string;
  @IsOptional() @IsString() @MaxLength(20000) loss_reason?: string;
  @IsOptional() @IsString() @MaxLength(20000) notes?: string;
  @IsOptional() @IsString() @MaxLength(20000) internal_notes?: string;
}
export class UpdateOpportunityDto extends PartialType(CreateOpportunityDto) {}
