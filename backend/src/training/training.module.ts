import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WorkforceModule } from '../workforce-management/workforce.module';
import {
  TrainingAssignment,
  TrainingCertificate,
  TrainingCourse,
  TrainingEvent,
  TrainingRequirement,
  TrainingSkill,
} from './entities';
import { TrainingController } from './training.controller';
import { TrainingService } from './training.service';

/** Course governance, assignments, certificates, competency and compliance. */
@Module({
  imports: [
    AuditModule,
    WorkforceModule,
    TypeOrmModule.forFeature([
      TrainingCourse,
      TrainingRequirement,
      TrainingAssignment,
      TrainingCertificate,
      TrainingSkill,
      TrainingEvent,
    ]),
  ],
  controllers: [TrainingController],
  providers: [TrainingService],
  exports: [TrainingService],
})
export class TrainingModule {}
