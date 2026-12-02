import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  AgingSnapshot,
  CollectionActivity,
  CollectionCase,
  CollectionPolicy,
  DunningCampaign,
  DunningNotice,
  PromiseToPay,
} from './entities';
import { CollectionsController } from './collections.controller';
import { CollectionsService } from './collections.service';

/** Accounts-receivable collections, dunning cadence and promise-to-pay. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      CollectionPolicy,
      CollectionCase,
      AgingSnapshot,
      DunningCampaign,
      DunningNotice,
      PromiseToPay,
      CollectionActivity,
    ]),
  ],
  controllers: [CollectionsController],
  providers: [CollectionsService],
  exports: [CollectionsService],
})
export class CollectionsModule {}
