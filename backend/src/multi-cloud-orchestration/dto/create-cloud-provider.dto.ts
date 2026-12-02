import {
  IsString,
  IsEnum,
  IsObject,
  IsBoolean,
  IsOptional,
  IsArray,
  IsNumber,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CloudProviderType } from '../entities/cloud-provider.entity';

class CredentialsDto {
  @IsOptional()
  @IsString()
  access_key_id?: string;

  @IsOptional()
  @IsString()
  secret_access_key?: string;

  @IsOptional()
  @IsString()
  session_token?: string;

  @IsOptional()
  @IsString()
  tenant_id?: string;

  @IsOptional()
  @IsString()
  client_secret?: string;

  @IsOptional()
  @IsString()
  project_id?: string;

  @IsOptional()
  @IsString()
  private_key?: string;

  @IsOptional()
  @IsString()
  client_email?: string;
}

class RegionConfigDto {
  @IsString()
  default_region: string;

  @IsArray()
  @IsString({ each: true })
  available_regions: string[];

  @IsString()
  preferred_region: string;
}

class ComputeConfigDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  instance_types?: string[];

  @IsOptional()
  @IsBoolean()
  spot_instance_enabled?: boolean;

  @IsOptional()
  @IsNumber()
  max_instances?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  zone_distribution?: string[];
}

export class CreateCloudProviderDto {
  @IsString()
  name: string;

  @IsEnum(CloudProviderType)
  provider_type: CloudProviderType;

  @IsString()
  account_id: string;

  @ValidateNested()
  @Type(() => CredentialsDto)
  credentials: CredentialsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RegionConfigDto)
  region_config?: RegionConfigDto;

  @IsOptional()
  @IsObject()
  networking?: {
    vpc_id?: string;
    subnet_ids?: string[];
    security_groups?: string[];
    private_endpoint?: boolean;
  };

  @IsOptional()
  @ValidateNested()
  @Type(() => ComputeConfigDto)
  compute_config?: ComputeConfigDto;

  @IsOptional()
  @IsObject()
  storage_config?: {
    bucket_names?: string[];
    storage_classes?: string[];
    replication_enabled?: boolean;
  };

  @IsOptional()
  @IsObject()
  labels?: Record<string, string>;

  @IsOptional()
  @IsObject()
  capabilities?: {
    serverless?: boolean;
    containers?: boolean;
    ml_services?: boolean;
    ai_services?: boolean;
    edge_computing?: boolean;
    gpu?: boolean;
  };

  @IsOptional()
  @IsObject()
  constraints?: {
    compliance_regions?: string[];
    data_residency?: boolean;
    encryption_at_rest?: boolean;
    encryption_in_transit?: boolean;
  };
}

export class UpdateCloudProviderDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CredentialsDto)
  credentials?: CredentialsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RegionConfigDto)
  region_config?: RegionConfigDto;

  @IsOptional()
  @IsObject()
  networking?: any;

  @IsOptional()
  @ValidateNested()
  @Type(() => ComputeConfigDto)
  compute_config?: ComputeConfigDto;

  @IsOptional()
  @IsObject()
  status?: 'active' | 'inactive' | 'error' | 'maintenance';

  @IsOptional()
  @IsObject()
  labels?: Record<string, string>;

  @IsOptional()
  @IsObject()
  capabilities?: any;

  @IsOptional()
  @IsObject()
  constraints?: any;
}