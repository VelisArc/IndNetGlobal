import {
  ApiProperty,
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
  CollaborationSessionType,
  CollaborationSessionStatus,
} from '../entities';

export class CreateSessionDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: CollaborationSessionType })
  @IsEnum(CollaborationSessionType)
  session_type: CollaborationSessionType;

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
}
