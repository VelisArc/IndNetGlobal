import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  FreightAuditFinding,
  FreightAuditInvoice,
  FreightEvent,
  FreightPaymentRun,
  FreightRateCard,
} from './entities';
import { FreightAuditController } from './freight-audit.controller';
import { FreightAuditService } from './freight-audit.service';

/** Freight rate cards, invoice audit, exception findings and payment runs. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      FreightRateCard,
      FreightAuditInvoice,
      FreightAuditFinding,
      FreightPaymentRun,
      FreightEvent,
    ]),
  ],
  controllers: [FreightAuditController],
  providers: [FreightAuditService],
  exports: [FreightAuditService],
})
export class FreightAuditModule {}
