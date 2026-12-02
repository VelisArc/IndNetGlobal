import { IsOptional, IsObject, IsString, IsArray } from 'class-validator';

export class CreateMLModelVersionDto {
  @IsOptional()
  @IsObject()
  hyperparameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  trainingConfig?: Record<string, any>;

  @IsOptional()
  @IsString()
  codeRepository?: string;

  @IsOptional()
  @IsString()
  codeCommitHash?: string;

  @IsOptional()
  @IsString()
  dockerImage?: string;

  @IsOptional()
  @IsObject()
  modelMetadata?: Record<string, any>;

  @IsOptional()
  @IsObject()
  modelPath?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}