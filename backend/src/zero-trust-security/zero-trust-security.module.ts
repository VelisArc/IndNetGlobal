import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ZeroTrustSecurityService } from './services/zero-trust-security.service';
import { ZeroTrustSecurityController } from './controllers/zero-trust-security.controller';
import { MfaService } from './services/mfa-service';
import {
  ZTDevice,
  ZTDeviceVerification,
  ZTPolicy,
  ZTPolicyEvaluation,
  ZTAccessLog,
  ZTRiskAssessment,
  ZTNetworkSegment,
  ZTApplicationPolicy,
  ZTBehavioralBaseline,
  ZTContinuousVerificationSession,
} from './entities/zero-trust.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      ZTDevice,
      ZTDeviceVerification,
      ZTPolicy,
      ZTPolicyEvaluation,
      ZTAccessLog,
      ZTRiskAssessment,
      ZTNetworkSegment,
      ZTApplicationPolicy,
      ZTBehavioralBaseline,
      ZTContinuousVerificationSession,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [ZeroTrustSecurityService, MfaService],
  controllers: [ZeroTrustSecurityController],
  exports: [ZeroTrustSecurityService, MfaService],
})
export class ZeroTrustSecurityModule {}