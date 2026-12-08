import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
} from 'class-validator';
import {
  CollaborationSessionStatus,
} from '../entities';

export class UpdateSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: CollaborationSessionStatus })
  @IsOptional()
  @IsEnum(CollaborationSessionStatus)
  status?: CollaborationSessionStatus;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  participants?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  moderators?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  observers?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  agenda?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  collaboration_rules?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  ai_assistance_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  outcome_summary?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  outcome_status?: string;
}
