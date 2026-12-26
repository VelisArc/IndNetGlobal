import {
  IsEmail,
  IsString,
  IsOptional,
  MinLength,
  MaxLength,
  IsBoolean,
  IsIn,
  Matches,
} from 'class-validator';
import { UserRole } from '../../types/index';
export { UserRole as Role };

export class LoginDto {
  @IsEmail()
  email: string;

  // Login must not re-apply the *registration* password policy: accounts
  // created before the policy was tightened (or through SSO provisioning)
  // would otherwise be unable to sign in. Only presence is required here;
  // the hash comparison is the actual authentication check.
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;

  @IsOptional()
  @IsString()
  mfa_token?: string;

  @IsOptional()
  @IsBoolean()
  remember_me?: boolean;
}

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
  password: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  first_name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  last_name: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  organization_name?: string;

  @IsOptional()
  @IsString()
  organization_type?: string;

  @IsOptional()
  @IsString()
  @IsEmail()
  organization_email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  country_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  address_line_1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  // NOTE: `role` is intentionally NOT accepted on public registration.
  // Privilege assignment happens only through invitations/admin flows.
  @IsOptional()
  @IsString()
  invitation_token?: string;
}

export class RegisterStartDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
  password: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  first_name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  last_name: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  invitation_token?: string;
}

export class RegisterVerifyOtpDto {
  @IsEmail()
  email: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  otp: string;
}

export class RegisterResendOtpDto {
  @IsEmail()
  email: string;
}

export class RegisterCompleteDto {
  @IsEmail()
  email: string;

  // Issued by /auth/register/verify-otp and bound to this email address.
  @IsString()
  @MinLength(20)
  @MaxLength(2048)
  registration_token: string;

  @IsString()
  @MinLength(2)
  @MaxLength(10)
  country_code: string;

  @IsString()
  @MinLength(5)
  @MaxLength(30)
  phone: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  country: string;

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  address_line_1: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city: string;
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
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  reset_token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
  password: string;

  // Confirmation is a client-side UX concern; when supplied it is validated.
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  confirm_password?: string;
}

export class VerifyOtpDto {
  @IsEmail()
  email: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be 6 digits' })
  otp: string;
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

  // SUPER_ADMIN can never be granted through an organisation invitation.
  @IsIn([
    UserRole.ORG_ADMIN,
    UserRole.PROCUREMENT_MANAGER,
    UserRole.APPROVER,
    UserRole.FINANCE_VIEWER,
    UserRole.PRODUCT_DESIGNER,
    UserRole.VIEWER,
  ])
  role: UserRole;

  @IsOptional()
  @IsString()
  team_id?: string;

  @IsOptional()
  @IsString()
  message?: string;
}

export class AcceptInviteDto {
  @IsString()
  @MinLength(16)
  @MaxLength(128)
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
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
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
  new_password: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  confirm_password?: string;
}

export class Disable2FADto {
  // Optional: cancelling a pending (unconfirmed) enrolment needs no code.
  // Disabling an active TOTP secret still requires one in the service.
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(6)
  code?: string;
}

export class RequestAccountDeletionDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}

export class ConfirmAccountDeletionDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be 6 digits' })
  otp: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Authenticator code must be 6 digits' })
  mfa_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}

export class ReactivateAccountRequestDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}

export class ReactivateAccountConfirmDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be 6 digits' })
  otp: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Authenticator code must be 6 digits' })
  mfa_token?: string;
}
