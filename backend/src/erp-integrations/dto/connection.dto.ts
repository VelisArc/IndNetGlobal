import { IsString, IsOptional, IsUrl, IsNumber, IsUUID } from 'class-validator';

export class CreateConnectionDto {
  @IsString()
  connectionName: string;

  @IsUrl()
  endpointUrl: string;

  @IsOptional()
  @IsString()
  companyCode?: string;

  @IsOptional()
  @IsString()
  plantCode?: string;

  @IsOptional()
  @IsString()
  storageLocation?: string;
}

export class UpdateConnectionDto {
  @IsOptional()
  @IsString()
  connectionName?: string;

  @IsOptional()
  @IsUrl()
  endpointUrl?: string;

  @IsOptional()
  @IsString()
  companyCode?: string;

  @IsOptional()
  @IsString()
  plantCode?: string;

  @IsOptional()
  @IsString()
  storageLocation?: string;

  @IsOptional()
  isDefault?: boolean;
}