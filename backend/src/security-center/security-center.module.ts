import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  MfaSetting,
  TrustedDevice,
  SecurityEvent,
  ApiSession,
} from './entities';
import { SecurityEventEnhanced } from './entities/security-event-enhanced.entity';
import { SecurityAlertRule } from './entities/security-event-enhanced.entity';
import { ThreatIndicator } from './entities/security-event-enhanced.entity';
import { SecurityIncident } from './entities/security-event-enhanced.entity';
import { ComplianceAuditTrail } from './entities/security-event-enhanced.entity';
import { SecurityCenterService } from './service';
import { SecurityCenterExpandedService } from './service-expanded';
import { SecurityCenterController } from './controller';
import { SecurityCenterExpandedController } from './controller-expanded';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      MfaSetting,
      TrustedDevice,
      SecurityEvent,
      ApiSession,
      // Enhanced security entities
      SecurityEventEnhanced,
      SecurityAlertRule,
      ThreatIndicator,
      SecurityIncident,
      ComplianceAuditTrail,
    ]),
  ],
  controllers: [SecurityCenterController, SecurityCenterExpandedController],
  providers: [SecurityCenterService, SecurityCenterExpandedService],
  exports: [SecurityCenterService, SecurityCenterExpandedService],
})
export class SecurityCenterModule {}
