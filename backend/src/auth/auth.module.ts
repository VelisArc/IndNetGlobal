import { Module, Global } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './services/auth.service';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { TwoFactorGuard } from './guards/two-factor.guard';
import { SessionGuard } from './guards/session.guard';
import { RolesGuard } from './guards/roles.guard';
import { SessionService } from './services/session.service';
import { TOTPService } from './services/totp.service';
import { AuthSecurityService } from './services/auth-security.service';
import { PrivacyDeletionService } from './services/privacy-deletion.service';
import { AccountDataExportService } from './services/account-data-export.service';
import { User } from '../iam/entities/user.entity';
import { ApiKey } from './entities/api-key.entity';
import { Organization } from '../iam/entities/organization.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { Session } from './entities/session.entity';
import { Invitation } from './entities/invitation.entity';
import { EmailVerification } from './entities/email-verification.entity';
import { PasswordReset } from './entities/password-reset.entity';
import { RegistrationOtp } from './entities/registration-otp.entity';
import { AccountDeletionRequest } from './entities/account-deletion-request.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import {
  SsoProviderEntity,
  UserDeviceEntity,
  BackupCodeEntity,
  SuspiciousActivityEntity,
  RecentLoginAttemptEntity,
} from './entities/security.entity';
import { CryptoService } from './services/crypto.service';
import { EmailService } from './services/email.service';
import { JwtUtil } from '../utils/jwt.util';
import { NotificationsModule } from '../notifications/notifications.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { appConfig } from '../config/app.config';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      ApiKey,
      Organization,
      CompanyProfile,
      Session,
      Invitation,
      EmailVerification,
      PasswordReset,
      RegistrationOtp,
      AccountDeletionRequest,
      AuditLog,
      SsoProviderEntity,
      UserDeviceEntity,
      BackupCodeEntity,
      SuspiciousActivityEntity,
      RecentLoginAttemptEntity,
    ]),
    JwtModule.register({
      secret: appConfig.jwtSecret,
      signOptions: { expiresIn: appConfig.jwtExpiresIn } as any,
    }),
    NotificationsModule,
    EntitlementsModule,
  ],
  providers: [
    AuthService,
    SessionService,
    TOTPService,
    AuthSecurityService,
    PrivacyDeletionService,
    AccountDataExportService,
    CryptoService,
    EmailService,
    JwtUtil,
    JwtAuthGuard,
    TwoFactorGuard,
    SessionGuard,
    RolesGuard,
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
  ],
  controllers: [AuthController],
  exports: [
    AuthService,
    SessionService,
    TOTPService,
    AuthSecurityService,
    PrivacyDeletionService,
    CryptoService,
    EmailService,
    JwtUtil,
    JwtModule,
    JwtAuthGuard,
    TypeOrmModule,
  ],
})
export class AuthModule {}
