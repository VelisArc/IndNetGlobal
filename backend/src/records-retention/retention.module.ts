import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  DisposalRun,
  LegalHold,
  LegalHoldRecord,
  RetentionEvent,
  RetentionPolicy,
  RetainedRecord,
} from './entities';
import { RetentionController } from './retention.controller';
import { RetentionService } from './retention.service';

/** Retention policies, legal holds, disposal batches and compliance audit. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      RetentionPolicy,
      RetainedRecord,
      LegalHold,
      LegalHoldRecord,
      DisposalRun,
      RetentionEvent,
    ]),
  ],
  controllers: [RetentionController],
  providers: [RetentionService],
  exports: [RetentionService],
})
export class RetentionModule {}
