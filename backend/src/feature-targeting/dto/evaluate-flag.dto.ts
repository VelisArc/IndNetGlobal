import { IsOptional, IsString, IsUUID } from 'class-validator';

export class EvaluateFlagDto {
  @IsUUID()
  flagId!: string;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  context?: Record<string, unknown>;
}
