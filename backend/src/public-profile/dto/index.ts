import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  Min,
  Max,
  IsEnum,
  IsArray,
  ValidateNested,
  IsDateString,
  IsNotEmpty,
  IsEmail,
  MinLength,
  MaxLength,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';

// Company Profile DTOs
export class CreateCompanyProfileDto {
  @IsString()
  @IsNotEmpty()
  company_name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  registration_number?: string;

  @IsOptional()
  @IsString()
  cin_number?: string;

  @IsOptional()
  @IsString()
  pan_number?: string;

  @IsOptional()
  @IsString()
  gst_number?: string;

  @IsOptional()
  @IsString()
  iec_code?: string;

  @IsOptional()
  @IsString()
  msme_number?: string;

  @IsOptional()
  @IsString()
  website?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsBoolean()
  offers_logistics?: boolean;

  @IsOptional()
  @IsString()
  logo_url?: string;

  @IsOptional()
  @IsString()
  cover_image_url?: string;

  @IsOptional()
  @IsString()
  @IsEnum(['draft', 'active', 'suspended', 'blocked', 'deactivated'])
  status?: string;

  @IsOptional()
  @IsString()
  address_line_1?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  pin_code?: string;

  @IsOptional()
  @IsString()
  address_type?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssociatedCompanyDto)
  associated_companies?: AssociatedCompanyDto[];
}

export class AssociatedCompanyDto {
  @IsString()
  @IsOptional()
  id?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  location_name?: string;

  @IsOptional()
  latitude?: number | null;

  @IsOptional()
  longitude?: number | null;
}

export class UpdateCompanyProfileDto {
  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  website?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsBoolean()
  offers_logistics?: boolean;

  @IsOptional()
  @IsString()
  logo_url?: string;

  @IsOptional()
  @IsString()
  cover_image_url?: string;

  @IsOptional()
  @IsString()
  business_description?: string;

  @IsOptional()
  @IsString()
  establishment_nature?: string;

  @IsOptional()
  @IsString()
  legal_entity_name?: string;

  @IsOptional()
  @IsString()
  @IsEnum(['<1_cr', '1-10_cr', '10-50_cr', '50-100_cr', '100_cr_plus'])
  revenue_range?: string;

  @IsOptional()
  @IsString()
  @IsEnum(['<50', '50-200', '200-500', '500-1000', '1000_plus'])
  employee_count_range?: string;

  @IsOptional()
  social_links?: {
    linkedin?: string;
    facebook?: string;
    twitter?: string;
    instagram?: string;
  };

  @IsOptional()
  @IsString()
  preferences?: Record<string, unknown>;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssociatedCompanyDto)
  associated_companies?: AssociatedCompanyDto[];

  @IsOptional()
  @IsString()
  company_name?: string;

  @IsOptional()
  @IsString()
  company_type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  registration_number?: string;

  @IsOptional()
  @IsString()
  cin_number?: string;

  @IsOptional()
  @IsString()
  pan_number?: string;

  @IsOptional()
  @IsString()
  gst_number?: string;

  @IsOptional()
  @IsString()
  iec_code?: string;

  @IsOptional()
  @IsString()
  msme_number?: string;

  @IsOptional()
  @IsNumber()
  founded_year?: number;
}

// Address DTOs
export class AddAddressDto {
  @IsString()
  @IsNotEmpty()
  address_type: string;

  @IsString()
  @IsNotEmpty()
  address_line_1: string;

  @IsOptional()
  @IsString()
  address_line_2?: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsNotEmpty()
  state: string;

  @IsString()
  @IsNotEmpty()
  country: string;

  @IsString()
  @IsNotEmpty()
  pin_code: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

// Contact DTOs
export class AddContactDto {
  @IsString()
  @IsNotEmpty()
  contact_type: string;

  @IsString()
  @IsNotEmpty()
  first_name: string;

  @IsString()
  @IsNotEmpty()
  last_name: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  mobile?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

// Certification DTOs
export class AddCertificationDto {
  @IsString()
  @IsNotEmpty()
  certification_type: string;

  @IsString()
  @IsNotEmpty()
  certification_number: string;

  @IsString()
  @IsNotEmpty()
  issuing_body: string;

  @IsDateString()
  issued_date: string;

  @IsDateString()
  expiry_date: string;

  @IsOptional()
  @IsString()
  document_url?: string;

  @IsOptional()
  @IsString()
  scope_of_certification?: string;
}

// Bank Detail DTOs
export class AddBankDetailDto {
  @IsString()
  @IsNotEmpty()
  bank_name: string;

  @IsString()
  @IsNotEmpty()
  branch_name: string;

  @IsString()
  @IsNotEmpty()
  ifsc_code: string;

  @IsString()
  @IsNotEmpty()
  account_number: string;

  @IsString()
  @IsNotEmpty()
  account_type: string;

  @IsOptional()
  @IsString()
  account_holder_name?: string;

  @IsOptional()
  bank_address?: {
    address_line_1: string;
    city: string;
    state: string;
    country: string;
    pin_code: string;
  };

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

// Document DTOs
export class UploadDocumentDto {
  @IsString()
  @IsNotEmpty()
  document_type: string;

  @IsString()
  @IsNotEmpty()
  document_name: string;

  @IsString()
  @IsNotEmpty()
  document_url: string;

  @IsOptional()
  @IsString()
  document_number?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  expiry_date?: string;

  @IsOptional()
  @IsNumber()
  file_size_mb?: number;
}

// Verification DTOs
export class SubmitVerificationDto {
  @IsString()
  @IsNotEmpty()
  verification_type: string;

  @IsArray()
  evidence_docs: { name: string; url: string }[];

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ReviewVerificationDto {
  @IsIn(['approved', 'rejected', 'in_review'])
  status: 'approved' | 'rejected' | 'in_review';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

// Review DTOs
export class SubmitReviewDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  comment: string;

  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  @IsIn(['product', 'service', 'overall'])
  review_type?: string;
}

export class RespondToReviewDto {
  /** Empty text removes an existing public response. */
  @IsString()
  @MaxLength(2000)
  response_text: string;
}

// Search DTOs
export class SearchSuppliersDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  verification_status?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  min_rating?: number;

  @IsOptional()
  @IsEnum([
    'Buyer',
    'Supplier',
    'Manufacturer',
    'Distributor',
    'Exporter',
    'Importer',
    'ServiceProvider',
    'LogisticsPartner',
    'WarehouseOperator',
  ])
  type?: string;

  @IsOptional()
  @IsBoolean()
  has_certification?: boolean;

  @IsOptional()
  @IsString()
  certification_type?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsString()
  sort_by?: string;

  @IsOptional()
  @IsIn(['ASC', 'DESC'])
  sort_order?: 'ASC' | 'DESC';
}
