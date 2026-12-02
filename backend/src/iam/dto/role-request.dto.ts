import {
  IsString,
  IsUUID,
  IsOptional,
  IsEnum,
  MaxLength,
  Min,
} from 'class-validator';

export const VALID_ROLES = [
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
  'procurement_manager',
  'approver',
  'finance_viewer',
  'viewer',
  'product_designer',
] as const;

export type ValidRole = (typeof VALID_ROLES)[number];

export class CreateRoleRequestDto {
  @IsUUID()
  target_user_id: string;

  @IsEnum(VALID_ROLES)
  requested_role: ValidRole;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @Min(1)
  @MaxLength(168)
  expiration_hours?: number;
}

export class ApproveRoleRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class RejectRoleRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}