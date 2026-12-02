import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export interface TargetingConditionInput {
  attribute: string;
  operator: 'eq' | 'in' | 'contains' | 'gt' | 'lt' | 'gte' | 'lte';
  value: unknown;
}

export class CreateTargetingRuleDto {
  @IsUUID()
  flagId!: string;

  @IsString()
  name!: string;

  @IsArray()
  conditions!: TargetingConditionInput[];

  @IsOptional()
  @IsInt()
  @Min(0)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
