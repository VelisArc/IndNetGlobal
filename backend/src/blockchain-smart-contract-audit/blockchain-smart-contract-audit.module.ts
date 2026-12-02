import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import { SmartContractAudit } from './entities/smart-contract-audit.entity';
import { ContractVulnerability } from './entities/contract-vulnerability.entity';
import { AuditFinding } from './entities/audit-finding.entity';
import { ContractRemediation } from './entities/contract-remediation.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { SmartContractAuditService } from './services/smart-contract-audit.service';
import { SmartContractAuditController } from './controllers/smart-contract-audit.controller';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SmartContractAudit,
      ContractVulnerability,
      AuditFinding,
      ContractRemediation,
      Organization,
      User,
    ]),
    EventEmitterModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [SmartContractAuditController],
  providers: [SmartContractAuditService],
  exports: [SmartContractAuditService, TypeOrmModule],
})
export class BlockchainSmartContractAuditModule {}
