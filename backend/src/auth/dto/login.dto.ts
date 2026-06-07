import {
  IsEmail,
  IsString,
  IsOptional,
  MinLength,
  MaxLength,
  IsEnum,
  IsBoolean,
  IsInt,
  Min,
  Max,
} from 'class-validator';

export enum Role {
  SUPER_ADMIN = 'super_admin',
  ORG_ADMIN = 'org_admin',
  PROCUREMENT_MANAGER = 'procurement_manager',
  APPROVER = 'approver',
  FINANCE_VIEWER = 'finance_viewer',
  PRODUCT_DESIGNER = 'product_designer',
  VIEWER = 'viewer',
}

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsOptional()
  @IsString()
  mfa_token?: string;
}

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  first_name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  last_name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  organization_name: string;

  @IsOptional()
  @IsString()
  organization_type?: string;

  @IsOptional()
  @IsString()
  @IsEmail()
  organization_email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsString()
  invitation_token?: string;
}

export class RefreshTokenDto {
  @IsString()
  @MinLength(1)
  refresh_token: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(36)
  @MaxLength(36)
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  confirm_password: string;
}

export class VerifyEmailDto {
  @IsString()
  @MinLength(36)
  @MaxLength(36)
  token: string;
}

export class Verify2FADto {
  @IsString()
  @MinLength(6)
  @MaxLength(6)
  code: string;

  @IsOptional()
  @IsBoolean()
  remember_device?: boolean;
}

export class ResendOTPDto {
  @IsEmail()
  email: string;
}

export class InviteMemberDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsEnum(Role)
  role: Role;

  @IsOptional()
  @IsString()
  team_id?: string;

  @IsOptional()
  @IsString()
  message?: string;
}

export class AcceptInviteDto {
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsString()
  @MinLength(2)
  first_name: string;

  @IsString()
  @MinLength(2)
  last_name: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  first_name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  last_name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  timezone?: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(8)
  current_password: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  new_password: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  confirm_password: string;
}

export class SearchQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  sort_by?: string;

  @IsOptional()
  @IsString()
  sort_order?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  min_price?: string;

  @IsOptional()
  max_price?: string;
}
