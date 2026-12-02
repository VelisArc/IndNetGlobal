import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  RecruitmentApplication,
  RecruitmentCandidate,
  RecruitmentInterview,
  RecruitmentJob,
  RecruitmentOffer,
} from './entities';
import { RecruitmentController } from './recruitment.controller';
import { RecruitmentService } from './recruitment.service';

/** Recruitment & ATS: jobs, candidates, applications, interviews, offers. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      RecruitmentJob,
      RecruitmentCandidate,
      RecruitmentApplication,
      RecruitmentInterview,
      RecruitmentOffer,
    ]),
  ],
  controllers: [RecruitmentController],
  providers: [RecruitmentService],
  exports: [RecruitmentService],
})
export class RecruitmentModule {}
