import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { TrainingModule } from '../training/training.module';
import {
  Application,
  Candidate,
  Offer,
  Interview,
  RecruitingEvent,
  Requisition,
} from './entities';
import { RecruitingController } from './recruiting.controller';
import { RecruitingService } from './recruiting.service';

/** Tenant-scoped talent acquisition and offer lifecycle. */
@Module({
  imports: [
    AuditModule,
    TrainingModule,
    TypeOrmModule.forFeature([
      Requisition,
      Candidate,
      Application,
      Interview,
      Offer,
      RecruitingEvent,
    ]),
  ],
  controllers: [RecruitingController],
  providers: [RecruitingService],
  exports: [RecruitingService],
})
export class RecruitingModule {}
