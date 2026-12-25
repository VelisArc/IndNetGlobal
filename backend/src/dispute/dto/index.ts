import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  IsInt,
  Min,
  MaxLength,
  MinLength,
} from 'class-validator';

export const DISPUTE_REASONS = [
  'not_delivered',
  'damaged',
  'not_as_described',
  'quality_issue',
  'payment_issue',
  'other',
] as const;

export const DISPUTE_RESOLUTIONS = [
  'refund',
  'replacement',
  'repair',
  'credit',
  'rejected',
  'other',
] as const;

export class CreateDisputeDto {
  @IsUUID()
  order_id: string;

  @IsIn(DISPUTE_REASONS)
  reason: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(4000)
  description: string;
}

export class DisputeMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message: string;
}

export class ProposeResolutionDto {
  @IsOptional()
  @IsUUID()
  expected_proposal_id?: string | null;

  @IsIn(DISPUTE_RESOLUTIONS)
  resolution: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class AcceptResolutionDto {
  @IsUUID()
  proposal_id: string;
}

export class SettlementSubmissionDto {
  @IsInt() @Min(0) revision: number;
  @IsString() @IsNotEmpty() @MinLength(3) @MaxLength(200) reference: string;
  @IsString() @IsNotEmpty() @MinLength(5) @MaxLength(2000) notes: string;
}

export class SettlementReviewDto {
  @IsInt() @Min(0) revision: number;
  @IsIn(['confirm', 'challenge']) decision: 'confirm' | 'challenge';
  @IsString() @IsNotEmpty() @MinLength(5) @MaxLength(2000) notes: string;
}

export class PlatformSettlementReviewDto {
  @IsInt() @Min(0) revision: number;
  @IsIn(['confirm', 'request_changes']) decision: 'confirm' | 'request_changes';
  @IsString() @IsNotEmpty() @MinLength(5) @MaxLength(2000) notes: string;
}

export class AdminDisputeUpdateDto {
  @IsIn(['under_review', 'resolved', 'rejected', 'closed'])
  status: string;

  @IsOptional()
  @IsIn(DISPUTE_RESOLUTIONS)
  resolution?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
