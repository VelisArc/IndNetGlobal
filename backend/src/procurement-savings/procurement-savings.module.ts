import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  ProcurementSavingsInitiative,
  ProcurementSavingsRealization,
  ProcurementShouldCostStudy,
} from './entities';
import { ProcurementSavingsController } from './procurement-savings.controller';
import { ProcurementSavingsService } from './procurement-savings.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      ProcurementSavingsInitiative,
      ProcurementSavingsRealization,
      ProcurementShouldCostStudy,
    ]),
  ],
  controllers: [ProcurementSavingsController],
  providers: [ProcurementSavingsService],
  exports: [ProcurementSavingsService],
})
export class ProcurementSavingsModule {}
