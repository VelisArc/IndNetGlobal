import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  Device,
  DeviceActivity,
  DeviceCertificate,
  NetworkPolicy,
  AccessPolicy,
  AuthenticationSession,
  ThreatDetection,
  DetectionRule,
  DataClassification,
  DLPIncident,
  SecurityPosture,
  ZeroTrustArchitecture,
} from './entities/zero-trust.entity';
import { ZeroTrustService } from './services/zero-trust.service';
import { ZeroTrustSecurityController } from './zero-trust-security.controller';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Device,
      DeviceActivity,
      DeviceCertificate,
      NetworkPolicy,
      AccessPolicy,
      AuthenticationSession,
      ThreatDetection,
      DetectionRule,
      DataClassification,
      DLPIncident,
      SecurityPosture,
      ZeroTrustArchitecture,
      Organization,
      User,
    ]),
    EventEmitterModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [ZeroTrustSecurityController],
  providers: [ZeroTrustService],
  exports: [ZeroTrustService],
})
export class ZeroTrustSecurityModule {}
