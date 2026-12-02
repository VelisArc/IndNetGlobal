import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ClmController } from './clm.controller';
import { ClmService } from './clm.service';
import {
  ClmAgreement,
  ClmAmendment,
  ClmApprovalStep,
  ClmObligation,
  ClmTemplate,
} from './entities/clm.entity';

/**
 * Contract lifecycle management.
 *
 * Keeps the commercial rate contracts of the procurement module separate from
 * the legal/commercial agreement lifecycle: templates, agreements, amendment
 * history, approval chains and the obligation register.
 */
@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      ClmTemplate,
      ClmAgreement,
      ClmObligation,
      ClmAmendment,
      ClmApprovalStep,
    ]),
  ],
  controllers: [ClmController],
  providers: [ClmService],
  exports: [ClmService],
})
export class ClmModule {}
