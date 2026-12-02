import { IsString, IsOptional, IsObject, IsArray } from 'class-validator';

export class CreateMLFeatureGroupDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  entityType: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  entityKeys?: string[];

  @IsOptional()
  @IsObject()
  offlineStoreConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  onlineStoreConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}