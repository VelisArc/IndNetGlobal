import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
} from 'class-validator';
import {
  CodeAssistantTask,
  CodeAssistantLanguage,
} from '../entities';

export class CreateSessionDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: CodeAssistantTask })
  @IsEnum(CodeAssistantTask)
  task_type: CodeAssistantTask;

  @ApiProperty({ enum: CodeAssistantLanguage })
  @IsEnum(CodeAssistantLanguage)
  language: CodeAssistantLanguage;

  @ApiProperty()
  @IsString()
  prompt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  context_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: any;
}
