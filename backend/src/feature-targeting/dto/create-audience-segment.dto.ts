import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export interface SegmentConditionInput {
  attribute: string;
  operator: 'eq' | 'in' | 'contains' | 'gt' | 'lt' | 'gte' | 'lte';
  value: unknown;
}

export class CreateAudienceSegmentDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  conditions!: SegmentConditionInput[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
