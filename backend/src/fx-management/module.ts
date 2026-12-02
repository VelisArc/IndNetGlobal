import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { FxConversion } from './entities/fx-conversion.entity';
import { FxGainLoss } from './entities/fx-gain-loss.entity';
import { FxRate } from './entities/fx-rate.entity';
import { FxManagementService } from './fx-management.service';
import { FxManagementController } from './fx-management.controller';

/** Organization-scoped FX rate book, conversion ledger and gain/loss register. */
@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([FxRate, FxConversion, FxGainLoss])],
  controllers: [FxManagementController],
  providers: [FxManagementService],
  exports: [FxManagementService],
})
export class FxManagementModule {}
