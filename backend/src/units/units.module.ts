import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';

import { UnitsController } from './units.controller';
import { UnitsService } from './units.service';
import { UomConversion, UomNormalisation, UomUnit } from './entities/units.entity';

/**
 * Unit-of-measure management and conversion.
 *
 * Provides the standard catalogue, tenant-defined units, explicit conversion
 * rules, a single conversion entry point and the normalisation ledger that
 * records how each converted figure was derived.
 */
@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([UomUnit, UomConversion, UomNormalisation]),
  ],
  controllers: [UnitsController],
  providers: [UnitsService],
  exports: [UnitsService],
})
export class UnitsModule {}
