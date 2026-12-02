import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  PimAttributeDefinition,
  PimChangeLog,
  PimChannel,
  PimProductRecord,
  PimSyndicationRun,
  PimTranslation,
} from './entities';
import { PimController } from './pim.controller';
import { PimService } from './pim.service';

/** Product information management with governed attributes and channel export. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PimAttributeDefinition,
      PimProductRecord,
      PimChannel,
      PimTranslation,
      PimSyndicationRun,
      PimChangeLog,
    ]),
  ],
  controllers: [PimController],
  providers: [PimService],
  exports: [PimService],
})
export class PimModule {}
