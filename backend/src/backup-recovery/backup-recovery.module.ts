import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BackupRecoveryService } from './backup-recovery.service';
import { BackupRecoveryController } from './backup-recovery.controller';
import { BackupJob } from './entities/backup-job.entity';
import { BackupRun } from './entities/backup-run.entity';
import { RestorePoint } from './entities/restore-point.entity';
import { DisasterRecoveryPlan } from './entities/disaster-recovery-plan.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    AuditModule,
    IamModule,
    TypeOrmModule.forFeature([
      BackupJob,
      BackupRun,
      RestorePoint,
      DisasterRecoveryPlan,
    ]),
  ],
  controllers: [BackupRecoveryController],
  providers: [BackupRecoveryService],
  exports: [BackupRecoveryService],
})
export class BackupRecoveryModule {}
