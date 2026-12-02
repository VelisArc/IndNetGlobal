import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsArray,
  ValidateNested,
  IsNumber,
  IsInt,
  Min,
  Max,
  IsBoolean,
  IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ProvenanceRecordType,
  ProvenanceStatus,
  BlockchainNetwork,
} from '../entities/provenance-record.entity';

export class ProvenanceAttributeDto {
  @IsObject()
  @IsOptional()
  attributes?: Record<string, any>;

  @IsObject()
  @IsOptional()
  specifications?: Record<string, any>;
}

export class CertificationDto {
  @IsString()
  type: string;

  @IsString()
  issuer: string;

  @IsString()
  certificate_number: string;

  @IsString()
  issued_at: string;

  @IsOptional()
  @IsString()
  expires_at?: string;

  @IsOptional()
  @IsUrl()
  document_url?: string;

  @IsOptional()
  @IsBoolean()
  verified?: boolean;
}

export class ComplianceDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  regulations?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  standards?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AuditTrailDto)
  audit_trail?: AuditTrailDto[];
}

export class AuditTrailDto {
  @IsString()
  auditor: string;

  @IsString()
  date: string;

  @IsString()
  result: string;

  @IsOptional()
  @IsUrl()
  document_url?: string;
}

export class SustainabilityDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  carbon_footprint_kg_co2e?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  water_usage_liters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  energy_consumption_kwh?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  recycled_content_percent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  renewable_energy_percent?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  certifications?: string[];
}

export class OriginDto {
  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsString()
  facility?: string;

  @IsOptional()
  @IsObject()
  coordinates?: { lat: number; lng: number };

  @IsOptional()
  @IsString()
  harvest_date?: string;

  @IsOptional()
  @IsString()
  production_date?: string;
}

export class LocationDto {
  @IsEnum(['facility', 'warehouse', 'transit', 'customer', 'supplier'])
  type: 'facility' | 'warehouse' | 'transit' | 'customer' | 'supplier';

  @IsOptional()
  @IsString()
  facility_id?: string;

  @IsOptional()
  @IsString()
  facility_name?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsObject()
  coordinates?: { lat: number; lng: number };

  @IsOptional()
  @IsString()
  custody_holder?: string;

  @IsOptional()
  @IsString()
  since?: string;
}

export class QuantityDto {
  @IsNumber()
  @Min(0)
  value: number;

  @IsString()
  unit: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  original_value?: number;

  @IsOptional()
  @IsString()
  original_unit?: string;
}

export class PackagingDto {
  @IsString()
  type: string;

  @IsString()
  material: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  weight_kg?: number;

  @IsOptional()
  @IsObject()
  dimensions_cm?: { l: number; w: number; h: number };

  @IsOptional()
  @IsString()
  seal_type?: string;

  @IsOptional()
  @IsString()
  seal_number?: string;
}

export class StorageConditionsDto {
  @IsOptional()
  @IsNumber()
  temperature_min_c?: number;

  @IsOptional()
  @IsNumber()
  temperature_max_c?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  humidity_min_percent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  humidity_max_percent?: number;

  @IsOptional()
  @IsBoolean()
  light_sensitive?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  special_requirements?: string[];
}

export class BlockchainDto {
  @IsEnum(BlockchainNetwork)
  network: BlockchainNetwork;

  @IsOptional()
  @IsString()
  contract_address?: string;

  @IsOptional()
  @IsString()
  token_id?: string;

  @IsOptional()
  @IsEnum(['ERC721', 'ERC1155', 'ERC20', 'custom'])
  token_standard?: 'ERC721' | 'ERC1155' | 'ERC20' | 'custom';

  @IsOptional()
  @IsString()
  address?: string;
}

export class IpfsDto {
  @IsOptional()
  @IsString()
  cid?: string;

  @IsOptional()
  @IsUrl()
  gateway_url?: string;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  @IsOptional()
  @IsString()
  metadata_cid?: string;
}

export class DigitalTwinDto {
  @IsOptional()
  @IsUrl()
  model_url?: string;

  @IsOptional()
  @IsUrl()
  sensor_data_url?: string;

  @IsOptional()
  @IsString()
  last_sync?: string;

  @IsOptional()
  @IsString()
  sync_frequency?: string;
}

export class QualityDto {
  @IsOptional()
  @IsString()
  grade?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TestResultDto)
  test_results?: TestResultDto[];

  @IsOptional()
  @IsString()
  expiry_date?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  shelf_life_days?: number;
}

export class TestResultDto {
  @IsString()
  test_name: string;

  @IsString()
  result: string;

  @IsString()
  standard: string;

  @IsString()
  tested_at: string;

  @IsString()
  tested_by: string;

  @IsOptional()
  @IsUrl()
  document_url?: string;
}

export class CreateProvenanceRecordDto {
  @IsUUID()
  organization_id: string;

  @IsEnum(ProvenanceRecordType)
  record_type: ProvenanceRecordType;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  batch_number?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  lot_number?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  serial_number?: string;

  @IsString()
  @Min(1)
  @Max(200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ProvenanceStatus)
  status?: ProvenanceStatus;

  @IsOptional()
  @IsObject()
  attributes?: Record<string, any>;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CertificationDto)
  certifications?: CertificationDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ComplianceDto)
  compliance?: ComplianceDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SustainabilityDto)
  sustainability?: SustainabilityDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => OriginDto)
  origin?: OriginDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => LocationDto)
  current_location?: LocationDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuantityDto)
  quantity?: QuantityDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PackagingDto)
  packaging?: PackagingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StorageConditionsDto)
  storage_conditions?: StorageConditionsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => BlockchainDto)
  blockchain?: BlockchainDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => IpfsDto)
  ipfs?: IpfsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => DigitalTwinDto)
  digital_twin?: DigitalTwinDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => QualityDto)
  quality?: QualityDto;
}