import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  MdmDomain,
  MdmRecord,
  MdmGoldenRecord,
  MdmDuplicateGroup,
  MdmSurvivorshipRule,
} from './entities';
import { MdmController } from './mdm.controller';
import { MdmService } from './mdm.service';

/**
 * Master Data Management (MDM): governed master-data domains, source records,
 * duplicate detection, golden-record survivorship merging, and audit trail.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      MdmDomain,
      MdmRecord,
      MdmGoldenRecord,
      MdmDuplicateGroup,
      MdmSurvivorshipRule,
    ]),
  ],
  controllers: [MdmController],
  providers: [MdmService],
  exports: [MdmService],
})
export class MdmModule {}
