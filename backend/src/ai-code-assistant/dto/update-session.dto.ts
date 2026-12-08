import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
} from 'class-validator';
import { CodeAssistantStatus } from '../entities';

export class UpdateSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: CodeAssistantStatus })
  @IsOptional()
  @IsEnum(CodeAssistantStatus)
  status?: CodeAssistantStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  generated_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanation?: string;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  suggestions?: any[];
}
