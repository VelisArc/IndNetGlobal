import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  TaxDocument,
  TaxDocumentLine,
  TaxEvent,
  TaxExemption,
  TaxRate,
} from './entities';
import { TaxEngineController } from './tax-engine.controller';
import { TaxEngineService } from './tax-engine.service';

/** Multi-jurisdiction tax determination, rate governance and exemptions. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      TaxRate,
      TaxDocument,
      TaxDocumentLine,
      TaxExemption,
      TaxEvent,
    ]),
  ],
  controllers: [TaxEngineController],
  providers: [TaxEngineService],
  exports: [TaxEngineService],
})
export class TaxEngineModule {}