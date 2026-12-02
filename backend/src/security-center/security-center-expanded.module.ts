import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { SecurityCenterController } from './controller';
import { SecurityCenterService } from './service';
import { SecurityCenterExpandedService } from './service-expanded';
import { SecurityEventEnhanced } from './entities/security-event-enhanced.entity';
import { SecurityAlertRule } from './entities/security-event-enhanced.entity';
import { ThreatIndicator } from './entities/security-event-enhanced.entity';
import { SecurityIncident } from './entities/security-event-enhanced.entity';
import { ComplianceAuditTrail } from './entities/security-event-enhanced.entity';

// Re-export enhanced entities
export { SecurityEventEnhanced, SecurityAlertRule, ThreatIndicator, SecurityIncident, ComplianceAuditTrail };

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      SecurityEventEnhanced,
      SecurityAlertRule,
      ThreatIndicator,
      SecurityIncident,
      ComplianceAuditTrail,
    ]),
  ],
  controllers: [SecurityCenterController],
  providers: [SecurityCenterService, SecurityCenterExpandedService],
  exports: [
    SecurityCenterService,
    SecurityCenterExpandedService,
    TypeOrmModule.forFeature([
      SecurityEventEnhanced,
      SecurityAlertRule,
      ThreatIndicator,
      SecurityIncident,
      ComplianceAuditTrail,
    ]),
  ],
})
export class SecurityCenterExpandedModule {}