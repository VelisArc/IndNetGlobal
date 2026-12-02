import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { BackupRecoveryController } from './controller';
import { BackupRecoveryService } from './service';
import { BackupJob, DisasterRecoveryDrill, RestorePoint } from './entities';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([BackupJob, RestorePoint, DisasterRecoveryDrill]),
  ],
  controllers: [BackupRecoveryController],
  providers: [BackupRecoveryService],
  exports: [BackupRecoveryService],
})
export class BackupRecoveryModule {}
