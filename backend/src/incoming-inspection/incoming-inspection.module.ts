import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  Inspection,
  InspectionDefect,
  InspectionEvent,
  InspectionLot,
} from './entities';
import { IncomingInspectionService } from './incoming-inspection.service';
import { IncomingInspectionController } from './incoming-inspection.controller';

/**
 * Incoming Quality Control (IQC) — receipt inspection, lot sampling plans,
 * defect capture and AQL accept/reject disposition.
 */
@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      Inspection,
      InspectionLot,
      InspectionDefect,
      InspectionEvent,
    ]),
  ],
  controllers: [IncomingInspectionController],
  providers: [IncomingInspectionService],
  exports: [IncomingInspectionService],
})
export class IncomingInspectionModule {}